//! Property tests for the pro-rata dividend math.
//!
//! Random sequences of `lock`, `unlock`, `start_period`, `distribute` and
//! `claim` over 2 to 6 holders are run against the contract and against a
//! small reference model. The model does not use the contract's accumulator.
//! It keeps, per holder, a list of locked lots tagged with the period they
//! were locked in, and applies the rule from the contract docs directly: a
//! lot earns for a period only if it was locked before that period began and
//! is still locked when the period is paid, and the newest tokens are the
//! first to leave on `unlock`. For each paid period the model works out every
//! holder's exact share `deposit * own_eligible / all_eligible` with integer
//! division and remainder.
//!
//! What is asserted, and where:
//! - Claims never exceed the deposit: `period_claims_stay_within_the_deposit`
//!   has every holder claim after each payout, so each claim covers exactly
//!   one period and can be compared with that period's deposit and with the
//!   holder's exact share. `late_claims_match_the_pro_rata_model` lets holders
//!   claim whenever they like and checks the running totals instead.
//! - A lock made after the period starts earns 0 for it:
//!   `late_lock_earns_nothing_for_that_period`, and in every sequence through
//!   the per-holder share (new lots are not eligible, so they add nothing).
//! - Claiming twice never pays twice: every claim in every sequence is
//!   followed by a second one that must return 0.
//! - Rounding dust is bounded and stays in the vault: see below.
//!
//! Operations the contract must refuse (zero amounts, unlocking more than is
//! locked, paying a dividend with nothing eligible, starting a period while
//! one is running) are generated on purpose. The test asserts the exact error
//! and, through the checks that follow every operation, that nothing moved.
//!
//! # Rounding dust
//!
//! Take a period with deposit `D`, paid to `E` eligible tokens held by `N`
//! holders. Two things round down:
//!
//! 1. `distribute` adds `floor(D * SCALE / E)` to the accumulator. The
//!    remainder `r <= E - 1` is credited to no one. That is `r / SCALE`
//!    stroops, less than one whole stroop unless `E` is above `SCALE`.
//! 2. `settle` credits `floor(tokens * (acc - debt) / SCALE)`, which drops
//!    less than one stroop. A holder is floored at most once for any given
//!    period: a late settle covers several periods with one floor, and the
//!    two floors of a pending merge cover the periods before and after the
//!    merge.
//!
//! So the dust of one period, in stroops, is at most
//!
//! ```text
//! floor((N * (SCALE - 1) + E - 1) / SCALE)
//! ```
//!
//! For any supply up to `SCALE` base units (10^11 whole tokens at 7 decimals)
//! this is at most `N`: one stroop per eligible holder, however large the
//! deposit. Above that it grows by one stroop per `SCALE` eligible tokens.
//! `one_stroop_per_holder_is_reached` shows the bound is tight. Over a whole
//! run the numerators are summed before dividing, because a holder who
//! settles late can lose accumulator remainders from several periods in one
//! floor.
//!
//! The dust is not lost: it stays in the vault's USDC balance. Nothing ever
//! credits it to a holder and the contract has no function that sweeps it, so
//! it remains there. The tests assert this on the balance itself: the vault
//! always holds exactly `deposits - claims`, and once everyone has claimed,
//! what is left equals the dust and is within the bound.
//!
//! # Running more cases
//!
//! The default case counts keep CI short. `PROPTEST_CASES=5000 cargo test -p
//! vault properties` runs a deeper search. A failing case is shrunk and its
//! seed is saved under `proptest-regressions/`, which should be committed.

extern crate std;

use super::*;
use core::cell::RefCell;
use proptest::prelude::*;
use proptest::strategy::ValueTree;
use proptest::test_runner::TestRunner;
use soroban_sdk::{testutils::EnvTestConfig, InvokeError};
use std::{println, vec::Vec};

const MAX_HOLDERS: usize = 6;
const MAX_OPS: usize = 48;

/// Amount ranges for one family of scenarios.
#[derive(Clone, Copy, Debug)]
struct Sizes {
    /// Share tokens minted to each holder.
    wallet: i128,
    /// Locks are drawn as whole multiples of `unit` and as arbitrary amounts
    /// up to `max_units * unit`.
    unit: i128,
    max_units: i128,
    max_deposit: i128,
}

/// Amounts like the ones on testnet: 7-decimal tokens, up to 5,000 per lock.
const EVERYDAY: Sizes = Sizes {
    wallet: 20_000 * U,
    unit: U,
    max_units: 5_000,
    max_deposit: 1_000_000_000_000,
};

/// A supply above `SCALE` base units, where the accumulator's own rounding is
/// worth more than a stroop per period.
const ABOVE_SCALE: Sizes = Sizes {
    wallet: 1_000 * SCALE,
    unit: SCALE,
    max_units: 200,
    max_deposit: 10_000_000_000_000,
};

#[derive(Clone, Debug)]
enum Op {
    /// Lock `amount`. Zero and more than the wallet holds are generated too.
    Lock {
        who: usize,
        amount: i128,
    },
    /// Unlock `permille` thousandths of what `who` has locked. Above 1000 it
    /// asks for more than is locked.
    Unlock {
        who: usize,
        permille: u32,
    },
    StartPeriod,
    /// Pay a dividend of `amount` (zero is generated too).
    Distribute {
        amount: i128,
    },
    Claim {
        who: usize,
    },
}

#[derive(Clone, Debug)]
struct Scenario {
    holders: usize,
    ops: Vec<Op>,
}

fn lock_amount(z: Sizes) -> impl Strategy<Value = i128> {
    prop_oneof![
        1 => Just(0i128),
        4 => 1..=999i128,
        6 => (1..=z.max_units).prop_map(move |n| n * z.unit),
        4 => 1..=z.max_units * z.unit,
    ]
}

fn deposit(z: Sizes) -> impl Strategy<Value = i128> {
    prop_oneof![
        1 => Just(0i128),
        3 => 1..=1_000i128,
        5 => (1..=100_000i128).prop_map(|n| n * U),
        5 => 1..=z.max_deposit,
    ]
}

fn op(z: Sizes) -> impl Strategy<Value = Op> {
    let permille = prop_oneof![7 => 1..=1_200u32, 3 => Just(1_000u32)];
    prop_oneof![
        5 => (0..MAX_HOLDERS, lock_amount(z)).prop_map(|(who, amount)| Op::Lock { who, amount }),
        3 => (0..MAX_HOLDERS, permille).prop_map(|(who, permille)| Op::Unlock { who, permille }),
        3 => Just(Op::StartPeriod),
        6 => deposit(z).prop_map(|amount| Op::Distribute { amount }),
        3 => (0..MAX_HOLDERS).prop_map(|who| Op::Claim { who }),
    ]
}

fn scenario(z: Sizes) -> impl Strategy<Value = Scenario> {
    (2..=MAX_HOLDERS, prop::collection::vec(op(z), 12..=MAX_OPS))
        .prop_map(|(holders, ops)| Scenario { holders, ops })
}

/// The reference model's view of one holder.
#[derive(Default)]
struct Holder {
    /// Locked tokens as `(period they were locked in, amount)`, oldest first.
    lots: Vec<(u32, i128)>,
    wallet: i128,
    /// USDC actually received from `claim`.
    claimed: i128,
    /// Sum over paid periods of `floor(exact share)`.
    floor_sum: i128,
    /// Number of paid periods in which the exact share was not a whole number.
    fractional: i128,
    /// The least the contract may have credited so far.
    least: i128,
    /// Coverage bookkeeping only.
    ever_locked: bool,
    touched_at: u32,
    topped_up: bool,
}

impl Holder {
    fn locked(&self) -> i128 {
        self.lots.iter().map(|lot| lot.1).sum()
    }

    /// Tokens locked before `period` began: the only ones that earn for it.
    fn eligible(&self, period: u32) -> i128 {
        self.lots
            .iter()
            .filter(|lot| lot.0 < period)
            .map(|lot| lot.1)
            .sum()
    }

    fn pending(&self, period: u32) -> i128 {
        self.locked() - self.eligible(period)
    }

    /// The newest tokens leave first.
    fn unlock(&mut self, mut amount: i128) {
        while amount > 0 {
            let newest = self.lots.last_mut().unwrap();
            let take = amount.min(newest.1);
            newest.1 -= take;
            amount -= take;
            if newest.1 == 0 {
                self.lots.pop();
            }
        }
    }

    /// The most the contract may have credited so far. The exact shares add
    /// up to less than `floor_sum + fractional`, and a holder who settles
    /// several periods at once keeps the fractions that add up to whole
    /// stroops, so the sum of the floors alone would be too strict.
    fn most(&self) -> i128 {
        self.floor_sum + (self.fractional - 1).max(0)
    }
}

struct Model {
    period: u32,
    holders: Vec<Holder>,
    deposited: i128,
    /// Sum of `dust_numerator` over the paid periods.
    dust_numerator: i128,
}

impl Model {
    fn eligible_total(&self) -> i128 {
        self.holders.iter().map(|h| h.eligible(self.period)).sum()
    }

    fn pending_total(&self) -> i128 {
        self.holders.iter().map(|h| h.pending(self.period)).sum()
    }

    fn claimed_total(&self) -> i128 {
        self.holders.iter().map(|h| h.claimed).sum()
    }
}

/// Dust bound for one period, times `SCALE` (see the module docs).
fn dust_numerator(eligible_holders: i128, eligible_tokens: i128) -> i128 {
    eligible_holders * (SCALE - 1) + eligible_tokens - 1
}

/// The least the contract may credit a holder for one period: the floor of the
/// exact share, less one stroop for the `settle` floor and less the holder's
/// part of the accumulator remainder (zero unless they hold `SCALE` tokens).
fn least_for_period(floor_share: i128, eligible: i128) -> i128 {
    (floor_share - 1 - eligible / SCALE).max(0)
}

/// What the random sequences actually reached. Filled by `run` and checked by
/// `generator_reaches_the_interesting_states`.
#[derive(Default)]
struct Coverage {
    cases: u32,
    cases_with_3_paid_periods: u32,
    paid_periods: u32,
    periods_above_scale: u32,
    periods_with_a_late_lock: u32,
    mid_period_locks: u32,
    relocks_after_full_unlock: u32,
    restarts_after_everyone_left: u32,
    unlocks_of_pending_only: u32,
    unlocks_across_pending_and_earning: u32,
    partial_unlocks_of_earning: u32,
    full_unlocks_of_earning: u32,
    settles_spanning_periods: u32,
    merges_spanning_periods: u32,
    paying_claims: u32,
    dusty_periods: u32,
    periods_at_the_dust_bound: u32,
    refused_locks: u32,
    refused_unlocks: u32,
    refused_starts: u32,
    refused_distributes: u32,
}

/// A fresh vault in an `Env` that writes no snapshot file when dropped.
/// Otherwise every generated case would leave a JSON file in `test_snapshots/`.
fn quiet_setup() -> Setup {
    setup_in(Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    }))
}

/// True if the call was refused with exactly this contract error.
fn refused<T>(res: &Result<T, Result<soroban_sdk::Error, InvokeError>>, want: Error) -> bool {
    matches!(res, Err(Ok(e)) if *e == soroban_sdk::Error::from_contract_error(want as u32))
}

/// The pool's own bookkeeping agrees with the model.
fn check_pool(s: &Setup, m: &Model) -> Result<(), TestCaseError> {
    let pool = s.vault.pool(&s.share);
    prop_assert_eq!(pool.period, m.period);
    prop_assert_eq!(pool.active_total, m.eligible_total());
    prop_assert_eq!(pool.pending_total, m.pending_total());
    prop_assert_eq!(pool.total_distributed, m.deposited);
    Ok(())
}

/// The position's own bookkeeping agrees with the model.
fn check_position(pos: &Position, h: &Holder, period: u32) -> Result<(), TestCaseError> {
    prop_assert_eq!(pos.active, h.eligible(period));
    prop_assert_eq!(pos.pending, h.pending(period));
    Ok(())
}

/// Nothing is created or destroyed: the vault holds every locked token and
/// exactly the USDC that was deposited and not yet claimed.
fn check_conservation(s: &Setup, m: &Model) -> Result<(), TestCaseError> {
    let locked: i128 = m.holders.iter().map(Holder::locked).sum();
    prop_assert_eq!(s.share_balance(&s.vault.address), locked);
    prop_assert_eq!(
        s.usdc.balance(&s.vault.address),
        m.deposited - m.claimed_total(),
        "the vault must hold exactly the deposits that were not claimed"
    );
    Ok(())
}

/// One holder against the model. Returns what the contract has credited them
/// so far: USDC already claimed plus USDC still owed.
fn check_holder(s: &Setup, m: &Model, who: &[Address], i: usize) -> Result<i128, TestCaseError> {
    let h = &m.holders[i];
    let pos = s.vault.position(&s.share, &who[i]);
    check_position(&pos, h, m.period)?;
    prop_assert_eq!(s.share_balance(&who[i]), h.wallet);
    prop_assert_eq!(s.usdc.balance(&who[i]), h.claimed);
    let credited = h.claimed + pos.owed;
    prop_assert!(
        credited <= h.most(),
        "holder {} was credited {}, more than their pro-rata share allows ({})",
        i,
        credited,
        h.most()
    );
    prop_assert!(
        credited >= h.least,
        "holder {} was credited {}, less than their pro-rata share minus rounding ({})",
        i,
        credited,
        h.least
    );
    Ok(credited)
}

/// Every holder against the model, then the totals: no more is credited than
/// was deposited, and what is credited to no one stays within the dust bound.
fn check_everyone(s: &Setup, m: &Model, who: &[Address]) -> Result<(), TestCaseError> {
    let mut credited = 0;
    for i in 0..who.len() {
        credited += check_holder(s, m, who, i)?;
    }
    prop_assert!(
        credited <= m.deposited,
        "{} credited out of {} deposited",
        credited,
        m.deposited
    );
    let dust = m.deposited - credited;
    let bound = m.dust_numerator / SCALE;
    prop_assert!(dust <= bound, "dust {} is above the bound {}", dust, bound);
    Ok(())
}

/// Runs one scenario against the contract and the model.
///
/// With `claim_every_period` every holder claims right after each payout, so
/// each claim is the payout of exactly one period. Without it holders only
/// claim when the scenario says so.
fn run(
    sc: &Scenario,
    z: Sizes,
    claim_every_period: bool,
    cov: &mut Coverage,
) -> Result<(), TestCaseError> {
    let s = quiet_setup();
    StellarAssetClient::new(&s.env, &s.usdc.address)
        .mint(&s.company, &(MAX_OPS as i128 * z.max_deposit));
    let who: Vec<Address> = (0..sc.holders).map(|_| s.holder(z.wallet)).collect();
    let mut m = Model {
        period: 0,
        holders: (0..sc.holders)
            .map(|_| Holder {
                wallet: z.wallet,
                ..Holder::default()
            })
            .collect(),
        deposited: 0,
        dust_numerator: 0,
    };
    let mut paid_periods = 0u32;
    let mut starts = 0u32;
    // Only tracked when every period is claimed in full.
    let mut dust_in_vault = 0i128;

    for op in &sc.ops {
        // The holder whose position the operation touched, if any.
        let mut touched = None;
        match *op {
            Op::Lock { who: i, amount } => {
                let i = i % sc.holders;
                let period = m.period;
                let earning = m.eligible_total() > 0;
                let h = &mut m.holders[i];
                let res = s.vault.try_lock(&s.share, &who[i], &amount);
                if amount <= 0 {
                    prop_assert!(refused(&res, Error::InvalidAmount), "{:?}", res);
                    cov.refused_locks += 1;
                } else if amount > h.wallet {
                    // The share token refuses the transfer.
                    prop_assert!(res.is_err(), "{:?}", res);
                    cov.refused_locks += 1;
                } else {
                    prop_assert!(res.is_ok(), "{:?}", res);
                    if earning {
                        cov.mid_period_locks += 1;
                    }
                    if h.ever_locked && h.lots.is_empty() {
                        cov.relocks_after_full_unlock += 1;
                    }
                    let topped_up = h.eligible(period) > 0;
                    h.ever_locked = true;
                    h.lots.push((period, amount));
                    h.wallet -= amount;
                    touched = Some((i, topped_up));
                }
            }
            Op::Unlock { who: i, permille } => {
                let i = i % sc.holders;
                let period = m.period;
                let h = &mut m.holders[i];
                let locked = h.locked();
                let (pending, earning) = (h.pending(period), h.eligible(period));
                let amount = locked * i128::from(permille) / 1_000;
                let res = s.vault.try_unlock(&s.share, &who[i], &amount);
                if amount <= 0 {
                    prop_assert!(refused(&res, Error::InvalidAmount), "{:?}", res);
                    cov.refused_unlocks += 1;
                } else if amount > locked {
                    prop_assert!(refused(&res, Error::InsufficientLocked), "{:?}", res);
                    cov.refused_unlocks += 1;
                } else {
                    prop_assert!(res.is_ok(), "{:?}", res);
                    if amount <= pending {
                        cov.unlocks_of_pending_only += 1;
                    } else if earning > 0 {
                        if pending > 0 {
                            cov.unlocks_across_pending_and_earning += 1;
                        }
                        if amount == locked {
                            cov.full_unlocks_of_earning += 1;
                        } else {
                            cov.partial_unlocks_of_earning += 1;
                        }
                    }
                    h.unlock(amount);
                    h.wallet += amount;
                    touched = Some((i, false));
                }
            }
            Op::StartPeriod => {
                let res = s.vault.try_start_period(&s.share);
                if m.eligible_total() == 0 && m.pending_total() > 0 {
                    prop_assert!(matches!(res, Ok(Ok(p)) if p == m.period + 1), "{:?}", res);
                    m.period += 1;
                    starts += 1;
                    if starts > 1 {
                        cov.restarts_after_everyone_left += 1;
                    }
                } else {
                    prop_assert!(refused(&res, Error::PeriodRunning), "{:?}", res);
                    cov.refused_starts += 1;
                }
            }
            Op::Distribute { amount } => {
                let eligible = m.eligible_total();
                let res = s.vault.try_distribute(&s.share, &s.company, &amount);
                if amount <= 0 {
                    prop_assert!(refused(&res, Error::InvalidAmount), "{:?}", res);
                    cov.refused_distributes += 1;
                } else if eligible == 0 {
                    prop_assert!(refused(&res, Error::NoEligibleTokens), "{:?}", res);
                    cov.refused_distributes += 1;
                } else {
                    prop_assert!(res.is_ok(), "{:?}", res);
                    // Each holder's exact share of this period, from the
                    // tokens they had locked before it began.
                    let period = m.period;
                    let mut eligible_holders = 0;
                    let mut shares = Vec::new();
                    for h in m.holders.iter_mut() {
                        let own = h.eligible(period);
                        let floor_share = amount * own / eligible;
                        if own > 0 {
                            eligible_holders += 1;
                            h.floor_sum += floor_share;
                            h.fractional += i128::from(amount * own % eligible != 0);
                            h.least += least_for_period(floor_share, own);
                        }
                        shares.push((own, floor_share));
                    }
                    if m.pending_total() > 0 {
                        cov.periods_with_a_late_lock += 1;
                    }
                    if eligible > SCALE {
                        cov.periods_above_scale += 1;
                    }
                    let numerator = dust_numerator(eligible_holders, eligible);
                    m.dust_numerator += numerator;
                    m.deposited += amount;
                    m.period += 1;
                    paid_periods += 1;

                    if claim_every_period {
                        let mut paid = 0;
                        for (i, &(own, floor_share)) in shares.iter().enumerate() {
                            let got = s.vault.claim(&s.share, &who[i]);
                            m.holders[i].claimed += got;
                            m.holders[i].touched_at = m.period;
                            m.holders[i].topped_up = false;
                            prop_assert!(
                                got <= floor_share,
                                "holder {} claimed {} for a period where {} of the {} eligible \
                                 tokens were theirs and {} was paid",
                                i,
                                got,
                                own,
                                eligible,
                                amount
                            );
                            prop_assert!(
                                got >= least_for_period(floor_share, own),
                                "holder {} claimed only {} of a share of {}",
                                i,
                                got,
                                floor_share
                            );
                            paid += got;
                        }
                        prop_assert!(
                            paid <= amount,
                            "claims for the period ({}) exceed its deposit ({})",
                            paid,
                            amount
                        );
                        let dust = amount - paid;
                        let bound = numerator / SCALE;
                        prop_assert!(
                            dust <= bound,
                            "dust {} is above the bound {} for {} holders and {} tokens",
                            dust,
                            bound,
                            eligible_holders,
                            eligible
                        );
                        if dust > 0 {
                            cov.dusty_periods += 1;
                            if dust == bound {
                                cov.periods_at_the_dust_bound += 1;
                            }
                        }
                        // The dust of every period so far is still in the vault.
                        dust_in_vault += dust;
                        prop_assert_eq!(s.usdc.balance(&s.vault.address), dust_in_vault);
                        for holder in &who {
                            prop_assert_eq!(s.vault.claim(&s.share, holder), 0);
                        }
                    }
                    check_everyone(&s, &m, &who)?;
                }
            }
            Op::Claim { who: i } => {
                let i = i % sc.holders;
                let got = s.vault.claim(&s.share, &who[i]);
                m.holders[i].claimed += got;
                if got > 0 {
                    cov.paying_claims += 1;
                }
                // Claiming twice never pays twice.
                prop_assert_eq!(s.vault.claim(&s.share, &who[i]), 0);
                touched = Some((i, false));
            }
        }

        if let Some((i, topped_up)) = touched {
            let period = m.period;
            let h = &mut m.holders[i];
            // The call settled this holder. Note when one settle had to cover
            // two or more periods, and when it also merged a top-up.
            if period >= h.touched_at + 2 && h.floor_sum > 0 {
                cov.settles_spanning_periods += 1;
                if h.topped_up {
                    cov.merges_spanning_periods += 1;
                }
            }
            h.touched_at = period;
            h.topped_up = topped_up;
            check_holder(&s, &m, &who, i)?;
        }
        check_pool(&s, &m)?;
        check_conservation(&s, &m)?;
    }

    // Everyone collects what they are owed, once.
    for (i, holder) in who.iter().enumerate() {
        m.holders[i].claimed += s.vault.claim(&s.share, holder);
        prop_assert_eq!(s.vault.claim(&s.share, holder), 0);
    }
    check_everyone(&s, &m, &who)?;
    // Whatever was deposited and not paid out is dust. It is still in the
    // vault and within the bound for the whole run.
    let dust = m.deposited - m.claimed_total();
    prop_assert_eq!(s.usdc.balance(&s.vault.address), dust);
    prop_assert!((0..=m.dust_numerator / SCALE).contains(&dust));
    if claim_every_period {
        prop_assert_eq!(dust, dust_in_vault);
    }

    // Everyone can leave with all their tokens, and leaving pays nothing extra.
    for (i, holder) in who.iter().enumerate() {
        let locked = m.holders[i].locked();
        if locked > 0 {
            s.vault.unlock(&s.share, holder, &locked);
            m.holders[i].unlock(locked);
            m.holders[i].wallet += locked;
        }
        prop_assert_eq!(s.share_balance(holder), z.wallet);
        prop_assert_eq!(s.vault.claim(&s.share, holder), 0);
    }
    check_pool(&s, &m)?;
    check_conservation(&s, &m)?;

    cov.cases += 1;
    cov.paid_periods += paid_periods;
    if paid_periods >= 3 {
        cov.cases_with_3_paid_periods += 1;
    }
    Ok(())
}

/// `PROPTEST_CASES` overrides the per-test default, for deeper local runs.
fn cases(default: u32) -> ProptestConfig {
    let config = ProptestConfig::default();
    if std::env::var_os("PROPTEST_CASES").is_some() {
        config
    } else {
        ProptestConfig {
            cases: default,
            ..config
        }
    }
}

proptest! {
    #![proptest_config(cases(48))]

    /// With every holder claiming after each payout, a claim is the payout of
    /// one period. Per period: no holder gets more than the floor of their
    /// exact share or less than that minus the rounding, a holder with no
    /// eligible tokens gets nothing, the claims add up to at most the deposit,
    /// and the difference is within the dust bound and still in the vault.
    #[test]
    fn period_claims_stay_within_the_deposit(sc in scenario(EVERYDAY)) {
        run(&sc, EVERYDAY, true, &mut Coverage::default())?;
    }

    /// Holders claim at random moments, some of them many periods late. What
    /// each has been credited (claimed plus owed) stays between the bounds the
    /// model derives from the exact shares, the total never exceeds the
    /// deposits, and the uncredited remainder stays within the dust bound.
    #[test]
    fn late_claims_match_the_pro_rata_model(sc in scenario(EVERYDAY)) {
        run(&sc, EVERYDAY, false, &mut Coverage::default())?;
    }
}

proptest! {
    #![proptest_config(cases(32))]

    /// The same checks with more than `SCALE` base units locked, where the
    /// accumulator's remainder is worth whole stroops and the general form of
    /// the dust bound applies.
    #[test]
    fn dust_bound_holds_above_scale_supply(
        sc in scenario(ABOVE_SCALE),
        claim_every_period in any::<bool>(),
    ) {
        run(&sc, ABOVE_SCALE, claim_every_period, &mut Coverage::default())?;
    }
}

proptest! {
    #![proptest_config(cases(64))]

    /// A holder who locks while a period is running earns nothing when that
    /// period is paid and does not dilute the holders who were there from its
    /// start. They earn their pro-rata share of the next period.
    #[test]
    fn late_lock_earns_nothing_for_that_period(
        stakes in prop::collection::vec(1..=5_000 * U, 1..MAX_HOLDERS),
        late_stake in 1..=5_000 * U,
        earlier in prop::collection::vec(1..=1_000_000_000_000i128, 0..=3),
        first in 1..=1_000_000_000_000i128,
        second in 1..=1_000_000_000_000i128,
    ) {
        let s = quiet_setup();
        let early: Vec<Address> = stakes.iter().map(|&stake| s.holder(stake)).collect();
        for (holder, stake) in early.iter().zip(&stakes) {
            s.vault.lock(&s.share, holder, stake);
        }
        s.vault.start_period(&s.share);
        for amount in &earlier {
            s.vault.distribute(&s.share, &s.company, amount);
        }
        for holder in &early {
            s.vault.claim(&s.share, holder);
        }
        let in_vault = s.usdc.balance(&s.vault.address);

        // The late holder joins mid-period, right before the payout.
        let late = s.holder(late_stake);
        s.vault.lock(&s.share, &late, &late_stake);
        s.vault.distribute(&s.share, &s.company, &first);
        prop_assert_eq!(s.vault.position(&s.share, &late).owed, 0);
        prop_assert_eq!(s.vault.claim(&s.share, &late), 0);
        prop_assert_eq!(s.usdc.balance(&late), 0);

        // The whole payout went to the early holders, less the dust.
        let eligible: i128 = stakes.iter().sum();
        let mut paid = 0;
        for (holder, stake) in early.iter().zip(&stakes) {
            let got = s.vault.claim(&s.share, holder);
            prop_assert!(got <= first * stake / eligible);
            paid += got;
        }
        let dust = first - paid;
        let bound = dust_numerator(stakes.len() as i128, eligible) / SCALE;
        prop_assert!((0..=bound).contains(&dust), "dust {} is above the bound {}", dust, bound);
        prop_assert_eq!(s.usdc.balance(&s.vault.address), in_vault + dust);

        // From the next period the late tokens earn like any others.
        s.vault.distribute(&s.share, &s.company, &second);
        let share = second * late_stake / (eligible + late_stake);
        let got = s.vault.claim(&s.share, &late);
        prop_assert!(got == share || got == share - 1, "claimed {} of a share of {}", got, share);
        prop_assert_eq!(s.vault.claim(&s.share, &late), 0);
    }
}

/// The dust bound is reached: a single holder owns every eligible token, so
/// the exact share is the whole deposit, and still one stroop stays behind.
#[test]
fn one_stroop_per_holder_is_reached() {
    let s = quiet_setup();
    let a = s.holder(3 * U);
    s.vault.lock(&s.share, &a, &(3 * U));
    s.vault.start_period(&s.share);
    s.vault.distribute(&s.share, &s.company, &(10 * U));
    assert_eq!(dust_numerator(1, 3 * U) / SCALE, 1);
    assert_eq!(s.vault.claim(&s.share, &a), 10 * U - 1);
    assert_eq!(s.vault.claim(&s.share, &a), 0);
    // The stroop is neither owed to anyone nor gone: the vault still holds it.
    assert_eq!(s.vault.position(&s.share, &a).owed, 0);
    assert_eq!(s.usdc.balance(&s.vault.address), 1);
}

/// Everyone leaves, so nothing is earning any more, and a holder who comes back
/// starts a new earning period. Random sequences rarely get this far, so the
/// steps are spelled out. The second holder leaves without claiming first.
#[test]
fn vault_restarts_after_everyone_left() {
    let lock = |who, amount| Op::Lock { who, amount };
    let leave = |who| Op::Unlock {
        who,
        permille: 1_000,
    };
    let pay = |amount| Op::Distribute { amount };
    let sc = Scenario {
        holders: 2,
        ops: std::vec![
            lock(0, 3 * U),
            lock(1, 4 * U),
            Op::StartPeriod,
            pay(10 * U),
            Op::Claim { who: 0 },
            leave(0),
            leave(1),
            pay(10 * U), // refused: nothing is earning
            lock(0, 5 * U),
            pay(10 * U), // refused: the new lock is still pending
            Op::StartPeriod,
            pay(20 * U),
        ],
    };
    for claim_every_period in [false, true] {
        let mut cov = Coverage::default();
        run(&sc, EVERYDAY, claim_every_period, &mut cov).unwrap();
        assert_eq!(cov.restarts_after_everyone_left, 1);
        assert_eq!((cov.paid_periods, cov.refused_distributes), (2, 2));
    }
}

/// Random operations are often refused, so check on a fixed sample that the
/// sequences really get to the states the properties are about. The sample
/// is the same on every run (fixed seed).
#[test]
fn generator_reaches_the_interesting_states() {
    const SAMPLE: u32 = 48;
    let mut runner = TestRunner::deterministic();
    let cov = RefCell::new(Coverage::default());
    for case in 0..SAMPLE {
        // Three in four cases use everyday amounts, and half claim late.
        let z = if case % 4 == 3 { ABOVE_SCALE } else { EVERYDAY };
        let sc = scenario(z).new_tree(&mut runner).unwrap().current();
        run(&sc, z, case % 2 == 0, &mut cov.borrow_mut()).unwrap();
    }
    let c = cov.into_inner();
    macro_rules! reached {
        ($($what:ident >= $at_least:expr,)*) => {$(
            println!("{:>6}  {}", c.$what, stringify!($what));
            assert!(c.$what >= $at_least, "{}: {}", stringify!($what), c.$what);
        )*};
    }
    reached! {
        cases >= SAMPLE,
        cases_with_3_paid_periods >= 24,
        paid_periods >= 144,
        periods_above_scale >= 12,
        periods_with_a_late_lock >= 48,
        mid_period_locks >= 48,
        relocks_after_full_unlock >= 4,
        unlocks_of_pending_only >= 8,
        unlocks_across_pending_and_earning >= 2,
        partial_unlocks_of_earning >= 12,
        full_unlocks_of_earning >= 8,
        settles_spanning_periods >= 24,
        merges_spanning_periods >= 6,
        paying_claims >= 8,
        dusty_periods >= 48,
        periods_at_the_dust_bound >= 3,
        refused_locks >= 6,
        refused_unlocks >= 24,
        refused_starts >= 24,
        refused_distributes >= 24,
    }
}
