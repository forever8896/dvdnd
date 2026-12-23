//! Per-holder net dividends. Prototype for testnet, built only with the
//! `merkle` feature, so the default vault keeps its interface.
//!
//! `distribute` pays the same net amount per token, so it can't withhold 12.8%
//! from one holder and 25% from another. Here the company works out every
//! holder's net amount off-chain, commits the Merkle root of those amounts for
//! a period that has ended, and deposits their exact total. Holders claim with
//! a proof.
//!
//! - Locks and periods are the vault's own. A root is meant for whoever was
//!   earning when its period ended. The company applies that rule off-chain; the
//!   contract only sees the committed amounts, which later locks and unlocks
//!   don't change.
//! - A claim is recorded per (token, period, holder), separately from the
//!   position, so unlocking and locking again can't reopen it.
//! - A root pays only out of its own deposit. A wrong root can't reach USDC
//!   that belongs to another period, another token or `claim`.
//!
//! See `docs/vault-merkle-dividends.md` for the design and its limits.
#![allow(clippy::too_many_arguments)]

use soroban_sdk::{
    contractclient, contracterror, contractevent, contractimpl, contracttype, panic_with_error,
    token::{StellarAssetClient, TokenClient},
    xdr::ToXdr,
    Address, Bytes, BytesN, Env, Map, Symbol, TryFromVal, Val, Vec,
};

use crate::{
    load_pool, save_pool, usdc, DataKey, Error, Vault, VaultArgs, VaultClient, DAY_IN_LEDGERS,
    TTL_EXTEND_TO, TTL_THRESHOLD,
};

/// Every proof has this many hashes, so every claim does the same work. Room
/// for 65,536 holders; `offering` admits at most 2,000 per token.
pub const DEPTH: u32 = 16;
/// Holders have at least this long to claim before the payer can take back
/// what is left.
pub const MIN_CLAIM_WINDOW: u64 = 90 * 24 * 60 * 60;

const CLAIM_TTL_THRESHOLD: u32 = 90 * DAY_IN_LEDGERS;
const CLAIM_TTL_EXTEND_TO: u32 = 120 * DAY_IN_LEDGERS;

/// Leaves and inner nodes are hashed with different prefixes, so neither can
/// be passed off as the other.
const LEAF_PREFIX: u8 = 0;
const NODE_PREFIX: u8 = 1;

/// The part of `offering` that says who may pay a token's dividends. The raise
/// is read as a map, so new fields in it don't break this.
#[contractclient(name = "RaiseClient")]
pub trait RaiseInterface {
    fn raise(env: Env, raise_id: u32) -> Map<Symbol, Val>;
}

/// Codes start at 101 to stay clear of the vault's own `Error`.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum MerkleError {
    NotPayer = 101,
    PeriodNotEnded = 102,
    RootExists = 103,
    InvalidWindow = 104,
    NoRoot = 105,
    AlreadyClaimed = 106,
    InvalidLeaf = 107,
    InvalidProof = 108,
    Underfunded = 109,
    NotReclaimable = 110,
    Reclaimed = 111,
}

/// What one holder is due for one period, in USDC units. Hashed as
/// `sha256(0x00 || XDR(vault) || XDR(token) || XDR(leaf))`, so a proof is good
/// for one token in one vault. The vault's address differs between networks.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Leaf {
    pub period: u32,
    pub holder: Address,
    pub gross_amount: i128,
    pub tax_withheld: i128,
    pub net_amount: i128,
}

/// Per (share token, period).
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NetDistribution {
    pub root: BytesN<32>,
    /// Funded the deposit, and the only account it can go back to.
    pub payer: Address,
    pub total_net: i128,
    /// Deposited and not yet claimed or taken back.
    pub remaining: i128,
    /// From this time the payer can take back `remaining`. Never, if `None`.
    pub reclaim_after: Option<u64>,
    pub reclaimed: bool,
}

#[contracttype]
pub(crate) enum MerkleKey {
    /// (token, period)
    NetDistribution(Address, u32),
    /// (token, period, holder)
    NetClaimed(Address, u32, Address),
}

#[contractevent]
pub struct PeriodClosed {
    #[topic]
    pub token: Address,
    pub period: u32,
    pub eligible_tokens: i128,
}

#[contractevent]
pub struct RootCommitted {
    #[topic]
    pub token: Address,
    pub payer: Address,
    pub period: u32,
    pub root: BytesN<32>,
    pub total_net: i128,
    pub reclaim_after: Option<u64>,
}

#[contractevent]
pub struct NetClaimed {
    #[topic]
    pub token: Address,
    #[topic]
    pub holder: Address,
    pub period: u32,
    pub gross_amount: i128,
    pub tax_withheld: i128,
    pub net_amount: i128,
}

#[contractevent]
pub struct Reclaimed {
    #[topic]
    pub token: Address,
    pub payer: Address,
    pub period: u32,
    pub amount: i128,
}

#[contractimpl]
impl Vault {
    /// The company or its compliance account ends the running period without a
    /// uniform payout. Pending tokens become active, as in `distribute`.
    /// Returns the period that ended, ready for `commit_root`.
    pub fn close_period(env: Env, token: Address, from: Address, raise_id: u32) -> u32 {
        require_payer(&env, &token, &from, raise_id);
        let mut pool = load_pool(&env, &token);
        if pool.active_total <= 0 {
            panic_with_error!(&env, Error::NoEligibleTokens);
        }
        let ended = pool.period;
        let eligible_tokens = pool.active_total;
        pool.period += 1;
        pool.active_total += pool.pending_total;
        pool.pending_total = 0;

        let start_key = DataKey::PeriodStart(token.clone(), pool.period);
        env.storage().persistent().set(&start_key, &pool.acc);
        env.storage()
            .persistent()
            .extend_ttl(&start_key, TTL_THRESHOLD, TTL_EXTEND_TO);
        save_pool(&env, &token, &pool);
        PeriodClosed {
            token,
            period: ended,
            eligible_tokens,
        }
        .publish(&env);
        ended
    }

    /// The company or its compliance account commits what each holder is due
    /// for a period that has ended and deposits `total_net`, the sum of every
    /// leaf's `net_amount`. A period takes one root, and it can't be changed.
    ///
    /// Any ended period will do, however it ended. If someone ends a period early
    /// with a tiny `distribute`, the company can still pay that period's holders.
    pub fn commit_root(
        env: Env,
        token: Address,
        from: Address,
        raise_id: u32,
        period: u32,
        root: BytesN<32>,
        total_net: i128,
        reclaim_after: Option<u64>,
    ) {
        require_payer(&env, &token, &from, raise_id);
        if total_net <= 0 {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        let now = env.ledger().timestamp();
        if reclaim_after.is_some_and(|t| t < now.saturating_add(MIN_CLAIM_WINDOW)) {
            panic_with_error!(&env, MerkleError::InvalidWindow);
        }
        let mut pool = load_pool(&env, &token);
        // Nothing earns in period 0, which only collects the first locks.
        if period == 0 || period >= pool.period {
            panic_with_error!(&env, MerkleError::PeriodNotEnded);
        }
        if load_distribution(&env, &token, period).is_some() {
            panic_with_error!(&env, MerkleError::RootExists);
        }
        TokenClient::new(&env, &usdc(&env)).transfer(
            &from,
            env.current_contract_address(),
            &total_net,
        );

        pool.total_distributed += total_net;
        pool.last_distribution = now;
        save_pool(&env, &token, &pool);
        save_distribution(
            &env,
            &token,
            period,
            &NetDistribution {
                root: root.clone(),
                payer: from.clone(),
                total_net,
                remaining: total_net,
                reclaim_after,
                reclaimed: false,
            },
        );
        RootCommitted {
            token,
            payer: from,
            period,
            root,
            total_net,
            reclaim_after,
        }
        .publish(&env);
    }

    /// Pay the holder the net amount in their leaf, once. It doesn't matter
    /// what they have locked now. Claims stay open until the payer reclaims.
    pub fn claim_net(env: Env, token: Address, leaf: Leaf, proof: Vec<BytesN<32>>) -> i128 {
        leaf.holder.require_auth();
        let mut dist = load_distribution(&env, &token, leaf.period)
            .unwrap_or_else(|| panic_with_error!(&env, MerkleError::NoRoot));
        let claimed_key = MerkleKey::NetClaimed(token.clone(), leaf.period, leaf.holder.clone());
        if env.storage().persistent().has(&claimed_key) {
            panic_with_error!(&env, MerkleError::AlreadyClaimed);
        }
        if dist.reclaimed {
            panic_with_error!(&env, MerkleError::Reclaimed);
        }
        if leaf.net_amount <= 0
            || leaf.tax_withheld < 0
            || leaf.net_amount.checked_add(leaf.tax_withheld) != Some(leaf.gross_amount)
        {
            panic_with_error!(&env, MerkleError::InvalidLeaf);
        }
        if !verify(&env, &token, &leaf, &proof, &dist.root) {
            panic_with_error!(&env, MerkleError::InvalidProof);
        }
        // Only when the leaves add up to more than was deposited.
        if leaf.net_amount > dist.remaining {
            panic_with_error!(&env, MerkleError::Underfunded);
        }

        // Persistent, never temporary: an expired persistent entry is archived
        // and has to be restored, so it can't pass for an unclaimed one.
        env.storage().persistent().set(&claimed_key, &());
        env.storage().persistent().extend_ttl(
            &claimed_key,
            CLAIM_TTL_THRESHOLD,
            CLAIM_TTL_EXTEND_TO,
        );
        dist.remaining -= leaf.net_amount;
        save_distribution(&env, &token, leaf.period, &dist);
        TokenClient::new(&env, &usdc(&env)).transfer(
            &env.current_contract_address(),
            &leaf.holder,
            &leaf.net_amount,
        );
        NetClaimed {
            token,
            holder: leaf.holder,
            period: leaf.period,
            gross_amount: leaf.gross_amount,
            tax_withheld: leaf.tax_withheld,
            net_amount: leaf.net_amount,
        }
        .publish(&env);
        leaf.net_amount
    }

    /// The payer takes back what nobody claimed, once `reclaim_after` has
    /// passed. This ends the period's claims.
    pub fn reclaim(env: Env, token: Address, period: u32) -> i128 {
        let mut dist = load_distribution(&env, &token, period)
            .unwrap_or_else(|| panic_with_error!(&env, MerkleError::NoRoot));
        dist.payer.require_auth();
        if dist.reclaimed {
            panic_with_error!(&env, MerkleError::Reclaimed);
        }
        let now = env.ledger().timestamp();
        if dist.remaining == 0 || dist.reclaim_after.is_none_or(|t| now < t) {
            panic_with_error!(&env, MerkleError::NotReclaimable);
        }
        let amount = dist.remaining;
        dist.remaining = 0;
        dist.reclaimed = true;
        save_distribution(&env, &token, period, &dist);
        let mut pool = load_pool(&env, &token);
        pool.total_distributed -= amount;
        save_pool(&env, &token, &pool);
        TokenClient::new(&env, &usdc(&env)).transfer(
            &env.current_contract_address(),
            &dist.payer,
            &amount,
        );
        Reclaimed {
            token,
            payer: dist.payer,
            period,
            amount,
        }
        .publish(&env);
        amount
    }

    pub fn net_distribution(env: Env, token: Address, period: u32) -> Option<NetDistribution> {
        load_distribution(&env, &token, period)
    }

    pub fn net_claimed(env: Env, token: Address, period: u32, holder: Address) -> bool {
        env.storage()
            .persistent()
            .has(&MerkleKey::NetClaimed(token, period, holder))
    }
}

/// The vault has no admin, so the token itself says who may pay: its SAC admin
/// is `offering`, whose raise names the company and the compliance account.
fn require_payer(env: &Env, token: &Address, from: &Address, raise_id: u32) {
    from.require_auth();
    let offering = StellarAssetClient::new(env, token).admin();
    let raise = RaiseClient::new(env, &offering).raise(&raise_id);
    let terms: Map<Symbol, Val> = field(env, &raise, "terms");
    let is_payer =
        *from == field(env, &raise, "company") || *from == field(env, &terms, "compliance");
    if *token != field(env, &raise, "token") || !is_payer {
        panic_with_error!(env, MerkleError::NotPayer);
    }
}

fn field<T: TryFromVal<Env, Val>>(env: &Env, map: &Map<Symbol, Val>, name: &str) -> T {
    map.get(Symbol::new(env, name))
        .and_then(|v| T::try_from_val(env, &v).ok())
        .unwrap_or_else(|| panic_with_error!(env, MerkleError::NotPayer))
}

fn verify(
    env: &Env,
    token: &Address,
    leaf: &Leaf,
    proof: &Vec<BytesN<32>>,
    root: &BytesN<32>,
) -> bool {
    if proof.len() != DEPTH {
        return false;
    }
    let mut preimage = Bytes::from_array(env, &[LEAF_PREFIX]);
    preimage.append(&env.current_contract_address().to_xdr(env));
    preimage.append(&token.to_xdr(env));
    preimage.append(&leaf.to_xdr(env));
    let mut hash = env.crypto().sha256(&preimage).to_bytes();
    for sibling in proof.iter() {
        // The smaller hash goes first, so a proof needs no left/right flags.
        let (first, second) = if hash <= sibling {
            (hash, sibling)
        } else {
            (sibling, hash)
        };
        let mut preimage = Bytes::from_array(env, &[NODE_PREFIX]);
        preimage.append(first.as_ref());
        preimage.append(second.as_ref());
        hash = env.crypto().sha256(&preimage).to_bytes();
    }
    hash == *root
}

fn load_distribution(env: &Env, token: &Address, period: u32) -> Option<NetDistribution> {
    env.storage()
        .persistent()
        .get(&MerkleKey::NetDistribution(token.clone(), period))
}

fn save_distribution(env: &Env, token: &Address, period: u32, dist: &NetDistribution) {
    let key = MerkleKey::NetDistribution(token.clone(), period);
    env.storage().persistent().set(&key, dist);
    env.storage()
        .persistent()
        .extend_ttl(&key, CLAIM_TTL_THRESHOLD, CLAIM_TTL_EXTEND_TO);
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}
