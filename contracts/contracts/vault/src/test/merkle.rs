//! Tests for per-holder net dividends.
//!
//! The raise comes from the real `offering` contract, so the check on who may
//! pay runs against what `offering` actually returns. Trees are built here
//! from the rules in `docs/vault-merkle-dividends.md`, without the contract's
//! hashing code, and `hashes_match_the_javascript_sdk` ties both to values
//! computed with `@stellar/stellar-sdk`.

extern crate std;

use super::*;
use crate::merkle::{Leaf, MerkleError, MerkleKey, DEPTH, MIN_CLAIM_WINDOW};
use offering::{Exemption, Offering, OfferingClient, Terms};
use proptest::prelude::*;
use soroban_sdk::{
    contract, contractimpl,
    testutils::{storage::Persistent as _, EnvTestConfig, Ledger as _},
    xdr::{ScErrorType, ToXdr},
    Bytes, BytesN, InvokeError, Vec,
};
use std::vec::Vec as StdVec;

/// Withholding in basis points: France, individuals and companies.
const INDIVIDUAL: i128 = 1_280;
const CORPORATE: i128 = 2_500;

#[contract]
struct Registry;

#[contractimpl]
impl Registry {
    pub fn __constructor(env: Env, owner: Address) {
        env.storage().instance().set(&0u32, &owner);
    }
    pub fn owner_if_active(env: Env, _id: u32) -> Option<Address> {
        env.storage().instance().get(&0u32)
    }
}

/// The vault fixture plus an open raise for its share token.
struct Net {
    s: Setup,
    offering: OfferingClient<'static>,
    raise: u32,
    compliance: Address,
}

fn net_setup() -> Net {
    let s = setup_in(Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    }));
    let env = &s.env;
    env.ledger().set_timestamp(1_000);
    let registry = env.register(Registry, (s.company.clone(),));
    let other = Address::generate(env);
    let offering = OfferingClient::new(
        env,
        &env.register(
            Offering,
            (
                other.clone(),
                other.clone(),
                registry,
                s.vault.address.clone(),
                s.usdc.address.clone(),
                other,
                0i128,
            ),
        ),
    );
    let compliance = Address::generate(env);
    let raise = open_raise(&s, &offering, &s.share, &compliance);
    Net {
        offering,
        raise,
        compliance,
        s,
    }
}

fn open_raise(s: &Setup, offering: &OfferingClient, share: &Address, compliance: &Address) -> u32 {
    StellarAssetClient::new(&s.env, share).set_admin(&offering.address);
    let deadline = s.env.ledger().timestamp() + 1;
    let terms = Terms {
        exemption: Exemption::RegS,
        min_ticket: 0,
        max_holders: 100,
        lockup_until: deadline,
        compliance: compliance.clone(),
        verifier: None,
    };
    offering.open_raise(&1, share, &U, &U, &U, &deadline, &terms)
}

impl Net {
    /// A holder with `tokens` locked.
    fn locked(&self, tokens: i128) -> Address {
        let a = self.s.holder(tokens);
        self.s.vault.lock(&self.s.share, &a, &tokens);
        a
    }

    fn close(&self) -> u32 {
        self.s
            .vault
            .close_period(&self.s.share, &self.s.company, &self.raise)
    }

    fn tree(&self, leaves: &[Leaf]) -> Tree {
        Tree::new(&self.s.env, &self.s.vault.address, &self.s.share, leaves)
    }

    /// The company commits the tree for `leaves` and deposits their total.
    fn commit(&self, leaves: &[Leaf], reclaim_after: Option<u64>) -> Tree {
        let tree = self.tree(leaves);
        let total = leaves.iter().map(|l| l.net_amount).sum();
        let res = self.try_commit(
            &self.s.company,
            leaves[0].period,
            &tree.root(),
            total,
            reclaim_after,
        );
        assert_eq!(res, None);
        tree
    }

    /// The contract error code, or `None` on success.
    fn try_commit(
        &self,
        from: &Address,
        period: u32,
        root: &BytesN<32>,
        total_net: i128,
        reclaim_after: Option<u64>,
    ) -> Option<u32> {
        code(self.s.vault.try_commit_root(
            &self.s.share,
            from,
            &self.raise,
            &period,
            root,
            &total_net,
            &reclaim_after,
        ))
    }

    fn claim(&self, leaf: &Leaf, proof: &Vec<BytesN<32>>) -> Option<u32> {
        code(self.s.vault.try_claim_net(&self.s.share, leaf, proof))
    }

    fn remaining(&self, period: u32) -> i128 {
        self.s
            .vault
            .net_distribution(&self.s.share, &period)
            .unwrap()
            .remaining
    }

    fn vault_usdc(&self) -> i128 {
        self.s.usdc.balance(&self.s.vault.address)
    }
}

/// The contract error code of a refused call, `None` if it succeeded. Any
/// other failure is a bug in the test.
fn code<T, E>(res: Result<Result<T, E>, Result<soroban_sdk::Error, InvokeError>>) -> Option<u32> {
    match res {
        Ok(Ok(_)) => None,
        Err(Ok(e)) if e.is_type(ScErrorType::Contract) => Some(e.get_code()),
        Ok(Err(_)) => panic!("unexpected return value"),
        Err(e) => panic!("not a contract error: {e:?}"),
    }
}

fn is(e: MerkleError) -> Option<u32> {
    Some(e as u32)
}

/// What `holder` is due from `gross`, with tax rounded up to a whole stroop.
fn leaf(period: u32, holder: &Address, gross: i128, bps: i128) -> Leaf {
    let tax_withheld = (gross * bps + 9_999) / 10_000;
    Leaf {
        period,
        holder: holder.clone(),
        gross_amount: gross,
        tax_withheld,
        net_amount: gross - tax_withheld,
    }
}

/// A fixed-depth tree. Unused leaves are 32 zero bytes.
struct Tree {
    env: Env,
    levels: StdVec<StdVec<[u8; 32]>>,
    /// The hash of an unused subtree at each level.
    empty: StdVec<[u8; 32]>,
}

impl Tree {
    fn new(env: &Env, vault: &Address, token: &Address, leaves: &[Leaf]) -> Tree {
        env.cost_estimate().budget().reset_unlimited();
        let mut empty = std::vec![[0u8; 32]];
        let mut levels = std::vec![leaves
            .iter()
            .map(|l| {
                let mut b = Bytes::from_array(env, &[0]);
                b.append(&vault.to_xdr(env));
                b.append(&token.to_xdr(env));
                b.append(&l.clone().to_xdr(env));
                sha256(env, &b)
            })
            .collect::<StdVec<_>>()];
        for d in 0..DEPTH as usize {
            let pad = empty[d];
            let next = levels[d]
                .chunks(2)
                .map(|c| node(env, c[0], *c.get(1).unwrap_or(&pad)))
                .collect();
            levels.push(next);
            empty.push(node(env, pad, pad));
        }
        env.cost_estimate().budget().reset_default();
        Tree {
            env: env.clone(),
            levels,
            empty,
        }
    }

    fn root(&self) -> BytesN<32> {
        BytesN::from_array(&self.env, &self.levels[DEPTH as usize][0])
    }

    fn proof(&self, index: usize) -> Vec<BytesN<32>> {
        let mut proof = Vec::new(&self.env);
        for d in 0..DEPTH as usize {
            let sibling = self.levels[d]
                .get((index >> d) ^ 1)
                .unwrap_or(&self.empty[d]);
            proof.push_back(BytesN::from_array(&self.env, sibling));
        }
        proof
    }
}

fn node(env: &Env, a: [u8; 32], b: [u8; 32]) -> [u8; 32] {
    let mut preimage = [1u8; 65];
    preimage[1..33].copy_from_slice(&a.min(b));
    preimage[33..].copy_from_slice(&a.max(b));
    sha256(env, &Bytes::from_array(env, &preimage))
}

fn sha256(env: &Env, b: &Bytes) -> [u8; 32] {
    env.crypto().sha256(b).to_array()
}

#[test]
fn each_holder_gets_the_net_amount_at_their_own_rate() {
    let n = net_setup();
    let individual = n.locked(300 * U);
    let company = n.locked(100 * U);
    n.s.vault.start_period(&n.s.share);
    assert_eq!(n.close(), 1);

    // 400 USDC gross, one per token. A uniform payout can't produce this split.
    let leaves = [
        leaf(1, &individual, 300 * U, INDIVIDUAL),
        leaf(1, &company, 100 * U, CORPORATE),
    ];
    let before = n.s.usdc.balance(&n.s.company);
    let tree = n.commit(&leaves, None);
    let net = 261_6000000 + 75 * U;
    assert_eq!(before - n.s.usdc.balance(&n.s.company), net);
    assert_eq!(n.vault_usdc(), net);
    assert_eq!(n.s.vault.pool(&n.s.share).total_distributed, net);

    let paid = n.s.vault.claim_net(&n.s.share, &leaves[0], &tree.proof(0));
    assert_eq!(paid, 261_6000000);
    assert_eq!(n.s.usdc.balance(&individual), 261_6000000);
    assert_eq!(n.remaining(1), 75 * U);
    assert_eq!(n.claim(&leaves[1], &tree.proof(1)), None);
    assert_eq!(n.s.usdc.balance(&company), 75 * U);
    // Exact amounts, so nothing is left over as rounding dust.
    assert_eq!((n.remaining(1), n.vault_usdc()), (0, 0));
}

#[test]
fn unlocking_neither_loses_nor_repeats_a_claim() {
    let n = net_setup();
    let a = n.locked(300 * U);
    let b = n.locked(100 * U);
    n.s.vault.start_period(&n.s.share);
    n.close();
    let leaves = [
        leaf(1, &a, 300 * U, INDIVIDUAL),
        leaf(1, &b, 100 * U, CORPORATE),
    ];
    // b leaves after the period ended, before the root is even committed.
    n.s.vault.unlock(&n.s.share, &b, &(100 * U));
    let tree = n.commit(&leaves, None);
    assert_eq!(n.claim(&leaves[1], &tree.proof(1)), None);
    assert_eq!(n.s.usdc.balance(&b), 75 * U);

    assert!(!n.s.vault.net_claimed(&n.s.share, &1, &a));
    assert_eq!(n.claim(&leaves[0], &tree.proof(0)), None);
    assert!(n.s.vault.net_claimed(&n.s.share, &1, &a));
    let again = is(MerkleError::AlreadyClaimed);
    assert_eq!(n.claim(&leaves[0], &tree.proof(0)), again);
    n.s.vault.unlock(&n.s.share, &a, &(300 * U));
    assert_eq!(n.claim(&leaves[0], &tree.proof(0)), again);
    n.s.vault.lock(&n.s.share, &a, &(300 * U));
    assert_eq!(n.claim(&leaves[0], &tree.proof(0)), again);
    assert_eq!(n.s.usdc.balance(&a), 261_6000000);
}

#[test]
fn a_holder_listed_twice_is_paid_once() {
    let n = net_setup();
    let a = n.locked(100 * U);
    n.s.vault.start_period(&n.s.share);
    n.close();
    let leaves = [leaf(1, &a, 60 * U, 0), leaf(1, &a, 40 * U, 0)];
    let tree = n.commit(&leaves, None);
    assert_eq!(n.claim(&leaves[1], &tree.proof(1)), None);
    assert_eq!(
        n.claim(&leaves[0], &tree.proof(0)),
        is(MerkleError::AlreadyClaimed)
    );
    assert_eq!(n.s.usdc.balance(&a), 40 * U);
    assert_eq!((n.remaining(1), n.vault_usdc()), (60 * U, 60 * U));
}

#[test]
fn two_tokens_have_separate_roots_and_claims() {
    let n = net_setup();
    let env = &n.s.env;
    let a = n.locked(100 * U);
    n.s.vault.start_period(&n.s.share);
    n.close();
    let first = [leaf(1, &a, 100 * U, CORPORATE)];
    let first_tree = n.commit(&first, None);

    let share = env
        .register_stellar_asset_contract_v2(Address::generate(env))
        .address();
    let raise = open_raise(&n.s, &n.offering, &share, &n.compliance);
    StellarAssetClient::new(env, &share).mint(&a, &U);
    let v = &n.s.vault;
    v.lock(&share, &a, &U);
    v.start_period(&share);
    v.close_period(&share, &n.s.company, &raise);
    let second = [leaf(1, &a, 10 * U, INDIVIDUAL)];
    let second_tree = Tree::new(env, &v.address, &share, &second);
    let net = second[0].net_amount;
    let root = second_tree.root();
    v.commit_root(&share, &n.s.company, &raise, &1, &root, &net, &None);

    assert_eq!(
        code(v.try_claim_net(&share, &first[0], &first_tree.proof(0))),
        is(MerkleError::InvalidProof)
    );
    assert_eq!(n.claim(&first[0], &first_tree.proof(0)), None);
    assert_eq!(v.claim_net(&share, &second[0], &second_tree.proof(0)), net);
    assert_eq!(n.s.usdc.balance(&a), 75 * U + net);
    assert_eq!(n.vault_usdc(), 0);
}

/// The same root committed for another token, or in another vault, as when a
/// testnet root ends up on mainnet. Neither deposit can be claimed with it.
#[test]
fn a_proof_is_good_for_one_token_in_one_vault() {
    let n = net_setup();
    let env = &n.s.env;
    let a = n.locked(100 * U);
    n.s.vault.start_period(&n.s.share);
    n.close();
    let leaves = [leaf(1, &a, 100 * U, CORPORATE)];
    let tree = n.commit(&leaves, None);
    let (root, proof) = (tree.root(), tree.proof(0));

    let other_share = env
        .register_stellar_asset_contract_v2(Address::generate(env))
        .address();
    let other_raise = open_raise(&n.s, &n.offering, &other_share, &n.compliance);
    let other_vault = VaultClient::new(env, &env.register(Vault, (n.s.usdc.address.clone(),)));
    for (what, v, share, raise) in [
        ("another token", &n.s.vault, &other_share, other_raise),
        ("another vault", &other_vault, &n.s.share, n.raise),
    ] {
        StellarAssetClient::new(env, share).mint(&a, &U);
        v.lock(share, &a, &U);
        v.start_period(share);
        v.close_period(share, &n.s.company, &raise);
        v.commit_root(share, &n.s.company, &raise, &1, &root, &(75 * U), &None);
        assert_eq!(
            code(v.try_claim_net(share, &leaves[0], &proof)),
            is(MerkleError::InvalidProof),
            "{what}"
        );
    }
    assert_eq!(n.claim(&leaves[0], &proof), None);
    assert_eq!(n.s.usdc.balance(&a), 75 * U);
}

#[test]
fn refuses_altered_leaves_and_proofs() {
    let n = net_setup();
    let a = n.locked(300 * U);
    let b = n.locked(100 * U);
    n.s.vault.start_period(&n.s.share);
    n.close();
    n.close();
    let good = leaf(1, &a, 300 * U, INDIVIDUAL);
    let tree = n.commit(&[good.clone(), leaf(1, &b, 100 * U, CORPORATE)], None);
    n.commit(&[leaf(2, &b, 100 * U, CORPORATE)], None);
    let proof = tree.proof(0);

    let altered: [(&str, Leaf); 5] = [
        (
            "another holder",
            Leaf {
                holder: b.clone(),
                ..good.clone()
            },
        ),
        (
            "another period",
            Leaf {
                period: 2,
                ..good.clone()
            },
        ),
        (
            "less tax, more net",
            Leaf {
                tax_withheld: good.tax_withheld - 1,
                net_amount: good.net_amount + 1,
                ..good.clone()
            },
        ),
        (
            "more gross and net",
            Leaf {
                gross_amount: good.gross_amount + 1,
                net_amount: good.net_amount + 1,
                ..good.clone()
            },
        ),
        (
            "more gross and tax",
            Leaf {
                gross_amount: good.gross_amount + 1,
                tax_withheld: good.tax_withheld + 1,
                ..good.clone()
            },
        ),
    ];
    for (what, l) in altered {
        assert_eq!(n.claim(&l, &proof), is(MerkleError::InvalidProof), "{what}");
    }

    let mut flipped = proof.clone();
    let mut h = proof.get_unchecked(7).to_array();
    h[31] ^= 1;
    flipped.set(7, BytesN::from_array(&n.s.env, &h));
    let short = proof.slice(..DEPTH - 1);
    let mut long = proof.clone();
    long.push_back(BytesN::from_array(&n.s.env, &[0; 32]));
    for (what, p) in [
        ("another leaf's proof", tree.proof(1)),
        ("one flipped bit", flipped),
        ("too short", short),
        ("too long", long),
        ("empty", Vec::new(&n.s.env)),
    ] {
        assert_eq!(n.claim(&good, &p), is(MerkleError::InvalidProof), "{what}");
    }

    let unknown = Leaf {
        period: 3,
        ..good.clone()
    };
    assert_eq!(n.claim(&unknown, &proof), is(MerkleError::NoRoot));
    // None of that used up the claim.
    assert_eq!(n.claim(&good, &proof), None);
}

/// Fixed depth is what keeps every claim at the same cost.
#[test]
fn refuses_a_tree_of_another_depth() {
    let n = net_setup();
    let a = n.locked(100 * U);
    n.s.vault.start_period(&n.s.share);
    n.close();
    let leaves = [leaf(1, &a, 100 * U, 0)];
    let tree = n.tree(&leaves);
    let shallow = BytesN::from_array(&n.s.env, &tree.levels[3][0]);
    let commit = n.try_commit(&n.s.company, 1, &shallow, 100 * U, None);
    assert_eq!(commit, None);
    let proof = tree.proof(0).slice(..3);
    assert_eq!(n.claim(&leaves[0], &proof), is(MerkleError::InvalidProof));
}

#[test]
fn refuses_leaves_whose_amounts_do_not_add_up() {
    let n = net_setup();
    let a = n.locked(100 * U);
    n.s.vault.start_period(&n.s.share);
    n.close();
    let amounts = |gross_amount, tax_withheld, net_amount| Leaf {
        period: 1,
        holder: a.clone(),
        gross_amount,
        tax_withheld,
        net_amount,
    };
    // Even when the company put them in the tree.
    let bad = [
        amounts(100, 10, 91),
        amounts(100, -10, 110),
        amounts(100, 100, 0),
        amounts(i128::MIN, 1, i128::MAX),
    ];
    let tree = n.tree(&bad);
    assert_eq!(
        n.try_commit(&n.s.company, 1, &tree.root(), 1_000, None),
        None
    );
    for (i, l) in bad.iter().enumerate() {
        assert_eq!(n.claim(l, &tree.proof(i)), is(MerkleError::InvalidLeaf));
    }
}

#[test]
fn only_the_company_or_its_compliance_account_pays() {
    let n = net_setup();
    let env = &n.s.env;
    let a = n.locked(100 * U);
    n.s.vault.start_period(&n.s.share);
    let root = n.tree(&[leaf(1, &a, 100 * U, 0)]).root();
    let usdc = StellarAssetClient::new(env, &n.s.usdc.address);
    let not_payer = is(MerkleError::NotPayer);
    let close =
        |from: &Address, raise: u32| code(n.s.vault.try_close_period(&n.s.share, from, &raise));

    // The compliance account of another token's raise has no say here.
    let other_share = env.register_stellar_asset_contract_v2(Address::generate(env));
    let outsider = Address::generate(env);
    let other_raise = open_raise(&n.s, &n.offering, &other_share.address(), &outsider);
    usdc.mint(&outsider, &(1_000 * U));
    assert_eq!(close(&outsider, n.raise), not_payer);
    assert_eq!(close(&outsider, other_raise), not_payer);
    assert_eq!(close(&n.compliance, n.raise), None);
    assert_eq!(n.try_commit(&outsider, 1, &root, 100 * U, None), not_payer);

    // The role follows a hand-over in `offering`.
    let agent = Address::generate(env);
    for who in [&n.compliance, &agent] {
        usdc.mint(who, &(1_000 * U));
    }
    n.offering.set_raise_compliance(&n.raise, &agent);
    assert_eq!(
        n.try_commit(&n.compliance, 1, &root, 100 * U, None),
        not_payer
    );
    assert_eq!(n.try_commit(&agent, 1, &root, 100 * U, None), None);
    assert_eq!(n.s.usdc.balance(&agent), 900 * U);
}

#[test]
fn every_call_needs_the_right_signature() {
    let n = net_setup();
    let a = n.locked(100 * U);
    n.s.vault.start_period(&n.s.share);
    let v = &n.s.vault;
    let signer = || n.s.env.auths()[0].0.clone();

    v.close_period(&n.s.share, &n.s.company, &n.raise);
    assert_eq!(signer(), n.s.company);
    let leaves = [leaf(1, &a, 100 * U, 0), leaf(1, &n.compliance, U, 0)];
    let tree = n.tree(&leaves);
    let opens = n.s.env.ledger().timestamp() + MIN_CLAIM_WINDOW;
    v.commit_root(
        &n.s.share,
        &n.s.company,
        &n.raise,
        &1,
        &tree.root(),
        &(101 * U),
        &Some(opens),
    );
    assert_eq!(signer(), n.s.company);
    v.claim_net(&n.s.share, &leaves[0], &tree.proof(0));
    assert_eq!(signer(), a);
    n.s.env.ledger().set_timestamp(opens);
    n.close();

    // The same calls, with nobody signing.
    n.s.env.set_auths(&[]);
    assert!(v
        .try_close_period(&n.s.share, &n.s.company, &n.raise)
        .is_err());
    assert!(v
        .try_commit_root(
            &n.s.share,
            &n.s.company,
            &n.raise,
            &2,
            &tree.root(),
            &U,
            &None
        )
        .is_err());
    assert!(v
        .try_claim_net(&n.s.share, &leaves[1], &tree.proof(1))
        .is_err());
    assert!(v.try_reclaim(&n.s.share, &1).is_err());
    assert_eq!(n.remaining(1), U);

    n.s.env.mock_all_auths();
    v.reclaim(&n.s.share, &1);
    assert_eq!(signer(), n.s.company);
}

#[test]
fn a_root_is_final_and_only_for_a_period_that_ended() {
    let n = net_setup();
    let a = n.locked(100 * U);
    let root = n.tree(&[leaf(1, &a, 100 * U, 0)]).root();
    let commit = |period, total| n.try_commit(&n.s.company, period, &root, total, None);
    let running = is(MerkleError::PeriodNotEnded);

    // Nothing is earning yet, so there is no period to close.
    assert_eq!(
        code(
            n.s.vault
                .try_close_period(&n.s.share, &n.s.company, &n.raise)
        ),
        Some(Error::NoEligibleTokens as u32)
    );
    n.s.vault.start_period(&n.s.share);
    assert_eq!(commit(0, U), running);
    assert_eq!(commit(1, U), running);
    n.close();
    assert_eq!(commit(2, U), running);
    assert_eq!(commit(1, 0), Some(Error::InvalidAmount as u32));

    // Without the money there is no root.
    let too_much = n.s.usdc.balance(&n.s.company) + 1;
    assert!(commit(1, too_much).is_some());
    assert_eq!(n.s.vault.net_distribution(&n.s.share, &1), None);

    assert_eq!(commit(1, 100 * U), None);
    assert_eq!(commit(1, 100 * U), is(MerkleError::RootExists));
    assert_eq!(n.vault_usdc(), 100 * U);
}

#[test]
fn a_wrong_root_cannot_spend_other_money() {
    let n = net_setup();
    let a = n.locked(100 * U);
    let b = n.locked(100 * U);
    n.s.vault.start_period(&n.s.share);
    // Period 1 is a uniform payout that nobody has claimed yet.
    n.s.vault.distribute(&n.s.share, &n.s.company, &(50 * U));
    n.close();
    n.close();
    let ok = [leaf(3, &a, 40 * U, 0)];
    let ok_tree = n.commit(&ok, None);

    // Period 2: the leaves add up to 200 USDC, but only 150 were deposited.
    let bad = [leaf(2, &a, 100 * U, 0), leaf(2, &b, 100 * U, 0)];
    let bad_tree = n.tree(&bad);
    assert_eq!(
        n.try_commit(&n.s.company, 2, &bad_tree.root(), 150 * U, None),
        None
    );
    assert_eq!(n.claim(&bad[0], &bad_tree.proof(0)), None);
    assert_eq!(
        n.claim(&bad[1], &bad_tree.proof(1)),
        is(MerkleError::Underfunded)
    );
    assert!(!n.s.vault.net_claimed(&n.s.share, &2, &b));

    // Everyone else is still paid in full.
    assert_eq!(n.claim(&ok[0], &ok_tree.proof(0)), None);
    assert_eq!(n.s.vault.claim(&n.s.share, &a), 25 * U);
    assert_eq!(n.s.vault.claim(&n.s.share, &b), 25 * U);
    assert_eq!(n.vault_usdc(), 50 * U);
    assert_eq!(n.remaining(2), 50 * U);
}

#[test]
fn the_payer_takes_back_only_what_is_left_after_the_window() {
    let n = net_setup();
    let holders = [n.locked(100 * U), n.locked(100 * U), n.locked(100 * U)];
    n.s.vault.start_period(&n.s.share);
    n.close();
    n.close();
    let leaves = |p| holders.clone().map(|h| leaf(p, &h, 100 * U, CORPORATE));
    let now = n.s.env.ledger().timestamp();
    let opens = now + MIN_CLAIM_WINDOW;
    let first = leaves(1);
    let root = n.tree(&first).root();
    assert_eq!(
        n.try_commit(&n.s.company, 1, &root, 225 * U, Some(opens - 1)),
        is(MerkleError::InvalidWindow)
    );
    let start = n.s.usdc.balance(&n.s.company);
    let tree = n.commit(&first, Some(opens));
    n.commit(&leaves(2), None);
    let reclaim = |period: u32| code(n.s.vault.try_reclaim(&n.s.share, &period));

    assert_eq!(n.claim(&first[0], &tree.proof(0)), None);
    n.s.env.ledger().set_timestamp(opens - 1);
    assert_eq!(reclaim(1), is(MerkleError::NotReclaimable));
    n.s.env.ledger().set_timestamp(opens);
    // Claims stay open until the payer actually reclaims.
    assert_eq!(n.claim(&first[1], &tree.proof(1)), None);
    assert_eq!(n.s.vault.reclaim(&n.s.share, &1), 75 * U);
    assert_eq!(
        n.claim(&first[2], &tree.proof(2)),
        is(MerkleError::Reclaimed)
    );
    assert_eq!(reclaim(1), is(MerkleError::Reclaimed));
    assert_eq!(reclaim(9), is(MerkleError::NoRoot));

    // Period 2 has no reclaim date, and its deposit is untouched.
    n.s.env.ledger().set_timestamp(opens * 100);
    assert_eq!(reclaim(2), is(MerkleError::NotReclaimable));
    assert_eq!(n.vault_usdc(), 225 * U);
    assert_eq!(start - n.s.usdc.balance(&n.s.company), 375 * U);
    assert_eq!(n.s.vault.pool(&n.s.share).total_distributed, 375 * U);
}

/// Issue #45: anyone can end a period by distributing 1 stroop, which lets a
/// late lock share the next uniform payout. A root names the period it pays.
#[test]
fn a_one_stroop_payout_cannot_redirect_the_dividend() {
    let n = net_setup();
    let loyal = n.locked(100 * U);
    n.s.vault.start_period(&n.s.share);
    let flipper = n.locked(900 * U);
    StellarAssetClient::new(&n.s.env, &n.s.usdc.address).mint(&flipper, &1);
    n.s.vault.distribute(&n.s.share, &flipper, &1);

    let leaves = [leaf(1, &loyal, 100 * U, CORPORATE)];
    let tree = n.commit(&leaves, None);
    assert_eq!(n.claim(&leaves[0], &tree.proof(0)), None);
    assert_eq!(n.s.usdc.balance(&loyal), 75 * U);
    assert_eq!(n.s.vault.claim(&n.s.share, &flipper), 0);
}

#[test]
fn closing_a_period_keeps_the_vault_rules() {
    let n = net_setup();
    let a = n.locked(300 * U);
    n.s.vault.start_period(&n.s.share);
    n.s.vault.distribute(&n.s.share, &n.s.company, &(30 * U));
    let late = n.locked(100 * U);
    assert_eq!(n.close(), 2);

    // Closing credits nothing. The late lock earns from period 3 on.
    let p = n.s.vault.pool(&n.s.share);
    assert_eq!((p.period, p.active_total, p.pending_total), (3, 400 * U, 0));
    assert_eq!(n.s.vault.position(&n.s.share, &a).owed, 30 * U);
    assert_eq!(n.s.vault.position(&n.s.share, &late).owed, 0);
    assert_eq!(n.s.vault.position(&n.s.share, &late).active, 100 * U);
    n.s.vault.distribute(&n.s.share, &n.s.company, &(40 * U));
    assert_eq!(n.s.vault.claim(&n.s.share, &a), 60 * U);
    assert_eq!(n.s.vault.claim(&n.s.share, &late), 10 * U);
}

#[test]
fn a_claim_costs_the_same_for_2_and_2000_holders() {
    let cost = |holders: usize| {
        let n = net_setup();
        let a = n.locked(100 * U);
        n.s.vault.start_period(&n.s.share);
        n.close();
        let mut leaves = std::vec![leaf(1, &a, 100 * U, CORPORATE)];
        for _ in 1..holders {
            leaves.push(leaf(1, &Address::generate(&n.s.env), U, INDIVIDUAL));
        }
        let tree = n.commit(&leaves, None);
        assert_eq!(n.claim(&leaves[0], &tree.proof(0)), None);
        let r = n.s.env.cost_estimate().resources();
        (
            r.instructions,
            r.memory_read_entries + r.disk_read_entries,
            r.write_entries,
            r.write_bytes,
        )
    };
    assert_eq!(cost(2), cost(2_000));
}

#[test]
fn records_outlive_the_shortest_claim_window() {
    let n = net_setup();
    let a = n.locked(100 * U);
    n.s.vault.start_period(&n.s.share);
    n.close();
    let leaves = [leaf(1, &a, 100 * U, 0)];
    let tree = n.commit(&leaves, None);
    n.claim(&leaves[0], &tree.proof(0));
    let window = (MIN_CLAIM_WINDOW / (24 * 60 * 60)) as u32 * DAY_IN_LEDGERS;
    let share = &n.s.share;
    n.s.env.as_contract(&n.s.vault.address, || {
        for key in [
            MerkleKey::NetDistribution(share.clone(), 1),
            MerkleKey::NetClaimed(share.clone(), 1, a.clone()),
        ] {
            assert!(n.s.env.storage().persistent().get_ttl(&key) >= window);
        }
    });
}

/// Computed with `@stellar/stellar-sdk` 17.3.0 and the snippet in
/// `docs/vault-merkle-dividends.md`, so a tree built in JavaScript matches.
#[test]
fn hashes_match_the_javascript_sdk() {
    let n = net_setup();
    let env = &n.s.env;
    let address = |s| Address::from_str(env, s);
    let vault = address("CDTPBIP3WQ6ISGLNZ7F67BMQR4M2WTC7PTCPJRCSFBDJO5LWQPL67HTD");
    let token = address("CA6ENHU5NRMHLU32IPZVHVHYRZQ7Z6ASYZXO4NCXIZNEBMG2IFJ6AUB2");
    let a = address("GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
    let b = address("GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN");
    let leaves = [
        leaf(1, &a, 300 * U, INDIVIDUAL),
        leaf(1, &b, 100 * U, CORPORATE),
    ];
    let tree = Tree::new(env, &vault, &token, &leaves);
    let hex = |h: &[u8; 32]| {
        h.iter()
            .map(|b| std::format!("{b:02x}"))
            .collect::<std::string::String>()
    };
    assert_eq!(
        hex(&tree.levels[0][0]),
        "2316272673d277ed3fcdfd1a948060a3cb90d7e1a1b29ffed241bd6615501bd8"
    );
    assert_eq!(
        hex(&tree.root().to_array()),
        "9241558170ac834a0dd64e6238e8465d073225106c551da773bc69286aadcde4"
    );
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(48))]

    /// Any mix of positions and rates, claimed in any order: each holder ends
    /// up with exactly their own net amount and the deposit with exactly zero.
    #[test]
    fn claims_add_up_to_the_deposit(
        holders in prop::collection::vec(
            (1..=5_000 * U, prop::sample::select(std::vec![0, 1_000, 1_280, 1_500, 2_500, 2_800])),
            2..=9,
        ),
        gross in 1_000..=10_000_000_000_000i128,
        order in Just((0..9usize).collect::<StdVec<_>>()).prop_shuffle(),
    ) {
        let n = net_setup();
        let holders: StdVec<_> = holders.iter().map(|(t, bps)| (n.locked(*t), *t, *bps)).collect();
        n.s.vault.start_period(&n.s.share);
        let eligible = n.s.vault.pool(&n.s.share).active_total;
        n.close();
        // A holder whose net amount rounds to zero has nothing to claim.
        let leaves: StdVec<_> = holders
            .iter()
            .map(|(h, tokens, bps)| leaf(1, h, gross * tokens / eligible, *bps))
            .filter(|l| l.net_amount > 0)
            .collect();
        prop_assume!(!leaves.is_empty());
        let deposit: i128 = leaves.iter().map(|l| l.net_amount).sum();
        prop_assert!(deposit <= gross);
        let tree = n.commit(&leaves, None);
        prop_assert_eq!(n.vault_usdc(), deposit);

        let mut left = deposit;
        for i in order.into_iter().filter(|i| *i < leaves.len()) {
            prop_assert_eq!(n.claim(&leaves[i], &tree.proof(i)), None);
            prop_assert_eq!(n.s.usdc.balance(&leaves[i].holder), leaves[i].net_amount);
            left -= leaves[i].net_amount;
            prop_assert_eq!((n.remaining(1), n.vault_usdc()), (left, left));
        }
        prop_assert_eq!(left, 0);
    }
}
