# Unit Economics of a `dvdnd` Raise

- **Date:** 2026-12-12
- **Jurisdiction scope:** EU industrial SMEs (DE, FR, CZ, PT) raising under EU prospectus exemptions or parallel US Reg S / Rule 506(c), settling in Circle USDC on Stellar (`ARCHITECTURE.md`).
- **Companion dataset:** [`research_notes/unit-economics-model.csv`](./unit-economics-model.csv) contains all sourced unit inputs, investor counts, upfront vs. ongoing totals, and crowdfunding benchmarks.
- **Repository scope boundary:** Existing files cover Soroban smart-contract CPU budgets (`ARCHITECTURE.md`), country-level legal forms (`profit-right-legal-form.md`), cross-border WHT (`tax-usdc-distributions.md`), and competitor fee schedules (`comparable-platforms.md`). This memo models the **end-to-end issuer cost structure**, ongoing annual cost, minimum viable raise size, and cost-dominance sensitivity.

> **Disclaimer:** Cost ranges below combine published vendor/protocol schedules (Didit, Stellar, SEC Form D, Circle) with conservative European SME legal, audit, and registrar market benchmarks. Final budgets must be quoted by local counsel and auditors.

---

## 1. End-to-End Upfront Cost of One Raise

Using the baseline scenario in `unit-economics-model.csv` (`dvdnd` flat listing fee = **$5,000**; standardized EU direct DLT offering; optional $2,500 US Blue Sky fees included for raises ≥ $1M):

| Cost Component | Unit Basis | Sourced Rate & Primary Reference | $100k Raise (50 inv.) | $500k Raise (150 inv.) | $1.0M Raise (250 inv.) | $2.0M Raise (400 inv.) |
|---|---|---|---:|---:|---:|---:|
| **Legal structuring & exemption** | Fixed / raise | Standardized EU profit-right terms + corporate resolution + prospectus exemption memo ([Reg. (EU) 2017/1129](https://eur-lex.europa.eu/eli/reg/2017/1129/oj), Art. 1(3)/3(2)): **~$15,000** *(bespoke cross-border or dual Reg S + 506(c): $35k–$75k)* | $15,000 | $15,000 | $15,000 | $15,000 |
| **SEC Form D & Blue Sky** *(506(c) only)* | Fixed / state | Federal [SEC Form D](https://www.sec.gov/files/formd.pdf) ([17 CFR § 239.500](https://www.ecfr.gov/current/title-17/chapter-II/part-239/section-239.500)) = **$0**; state Blue Sky notice filings via [NASAA EFD](https://www.efdnasaa.org/) ≈ $250–$750/state (~$2,500 for 5 states) | $0 | $0 | $2,500 | $2,500 |
| **External DLT registrar / TA setup** | Fixed / raise | BaFin eWpG registrar / French DEEP agent / SEC TA onboarding or Luxembourg compartment allocation (`profit-right-legal-form.md`): **~$10,000** *($5k–$15k range)* | $10,000 | $10,000 | $10,000 | $10,000 |
| **`dvdnd` flat listing fee** | Fixed / raise | `offering.open_raise` flat fee (`ARCHITECTURE.md`): modeled at **$5,000** (sensitivity tested at $2.5k / $5k / $10k below) | $5,000 | $5,000 | $5,000 | $5,000 |
| **Investor KYC (Didit paid workflow)** | Per investor | [Didit Pricing](https://didit.me/pricing) (Dec 2026): Full KYC **$0.33** + Proof of Address **$0.20** + AML Screening **$0.20** = **$0.73/check** × 1.15 retry/drop-off factor = **$0.84/funded investor** *(Growth tier $99/mo gives 4% off; Scale $299/mo gives 10% off)* | $42 | $126 | $210 | $336 |
| **Anchor / FX on-ramp (EUR ↔ USDC)** | % of raise | [Circle Mint](https://www.circle.com/en/circle-mint) = **$0** 1:1 USD wire minting; EU EUR↔USDC SEP-24 anchor FX/ramp spread modeled at **0.50%** *(0.25%–0.75% typical; drops to ~0.15% with EURC)* | $500 | $2,500 | $5,000 | $10,000 |
| **Stellar fees & reserves** | Per investor | [Stellar Fees & Reserves Docs](https://developers.stellar.org/docs/learn/fundamentals/fees-resource-limits-metering): base fee `100 stroops` (`0.00001 XLM`), `0.5 XLM` per trustline subentry (~$0.12 @ $0.24/XLM), Soroban `gate` (~30M CPU verify + 19M insert, `ARCHITECTURE.md`) + `offering`/`vault` calls ≈ **~$0.20/investor** | $10 | $30 | $50 | $80 |
| **TOTAL UPFRONT COST** | | | **$30,552** | **$32,656** | **$37,760** | **$42,916** |
| **Upfront Cost (% of Raise)** | | | **30.55%** | **6.53%** | **3.78%** | **2.15%** |
| *Benchmark: Crowdcube / Republic (7% + $10k legal)* | | *`comparable-platforms.md` (7% issuer fee, excl. 2% securities kicker)* | *$17,000 (17.0%)* | *$45,000 (9.0%)* | *$80,000 (8.0%)* | *$150,000 (7.5%)* |

> **Optional US 506(c) accreditation note:** If US accredited investors invest **below** the SEC's March 2025 high-minimum self-certification threshold ($200k individual / $1M entity, `ARCHITECTURE.md`), third-party CPA/attorney/service verification (e.g., VerifyInvestor / Parallel Markets) adds **$50–$75 per US investor** ($2,500–$3,750 for 50 US investors) — still minor on a $1M+ raise.

---

## 2. Ongoing Annual Cost per Company (Year 2+)

| Ongoing Annual Item | Cost Basis | Annual Cost ($500k / 150 inv.) | Annual Cost ($1M / 250 inv.) | Notes & Sources |
|---|---|---:|---:|---|
| **Incremental statutory audit + profit-base cert** | Fixed / yr | **$8,000** *(or **$0** if already audited)* | **$8,000** *(or **$0** if already audited)* | Under [EU Accounting Directive 2013/34/EU](https://eur-lex.europa.eu/eli/dir/2013/34/oj) (thresholds updated by [Delegated Directive (EU) 2023/2775](https://eur-lex.europa.eu/eli/dir_del/2023/2775/oj): > €5M balance sheet / > €10M net turnover / > 50 staff), medium-sized industrial SMEs **already pay for a statutory audit**, making incremental profit-base certification only ~$1k–$3k/yr. Small unaudited SMEs face $8k–$20k/yr incremental cost. |
| **Registrar / Transfer Agent / Compliance maintenance** | Fixed / yr | **$6,000** | **$6,000** | Annual eWpG crypto registrar / DEEP control agent / TA retainer ($6k–$18k market range). |
| **Cross-border WHT filings & tax certificates** | Fixed / yr | **$2,500** | **$2,500** | Annual WHT returns and holder *Steuerbescheinigung* / IFU / CoR reconciliation (`tax-usdc-distributions.md`). |
| **Dividend USDC on-ramp spread (0.50%)** | 0.50% of annual payout | **$250** *(on $50k payout)* | **$500** *(on $100k payout)* | Converting EUR operating profit to USDC for `vault.distribute` (near-zero if EURC). |
| **Didit ongoing AML monitoring** | $0.07 / investor / yr | **$10.50** | **$17.50** | [Didit Pricing](https://didit.me/pricing) ($0.07/person/yr). |
| **Stellar `vault.distribute` + claims gas** | O(1) contract call | **< $5** | **< $5** | `vault.distribute` has no loop over holders (`ARCHITECTURE.md`); investor claims cost fractions of a cent. |
| **TOTAL ANNUAL (Unaudited Small SME)** | | **$16,760 / yr** *(3.35% of raise)* | **$17,018 / yr** *(1.70% of raise)* | |
| **TOTAL ANNUAL (Already-Audited Mid-Sized SME)** | | **$8,761 / yr** *(1.75% of raise)* | **$9,018 / yr** *(0.90% of raise)* | **Target ICP sweet spot!** |

---

## 3. Minimum Viable Raise Size & Investor Count Assumptions

For an established, profitable industrial SME comparing `dvdnd` against EU bank credit (4%–8% APR, debt covenants) or equity crowdfunding (7%–9% upfront + permanent equity dilution), **all-in upfront raise cost must stay below ~6%–7% of proceeds, and ongoing administrative drag must stay below ~1.5%–2.0%/yr of raised capital**.

| `dvdnd` Flat Fee | Fixed Upfront Base (Legal $15k + Registrar $10k + Fee) | Min. Raise to Hit ≤ 7% Upfront Cost | Min. Raise to Hit ≤ 5% Upfront Cost | Implied Investor Count (@ $4,000 avg ticket) | Beats Crowdcube/Republic (7% + $10k)? |
|---:|---:|---:|---:|---:|---|
| **$2,500** | $27,500 | **~$425,000** | **~$615,000** | 106–154 investors | Beats at **≥ $275k** |
| **$5,000** *(base)* | $30,000 | **~$465,000** | **~$670,000** | 116–168 investors | Beats at **≥ $315k** |
| **$10,000** | $35,000 | **~$540,000** | **~$780,000** | 135–195 investors | Beats at **≥ $390k** |

- **Hard economic floor:** Below **€350,000–€500,000**, fixed legal + registrar costs push upfront cost above **10%–30%** and ongoing compliance above **3%–8%/yr** — destroying issuer economics regardless of how cheap Stellar or Didit are.
- **Target sweet spot:** **€500,000 – €3,000,000** raises from **already-audited industrial SMEs**, funded by **100–400 investors** at **$2,500–$10,000 average ticket** (well inside `offering`'s `max_holders <= 2,000` Exchange Act § 12(g) ceiling!).
- **Why flat fee beats % fee:** At **$1,000,000**, `dvdnd` ($5k flat fee + $32.8k third-party costs = **$37.8k / 3.78%**) saves the SME **$42,240+** compared to Crowdcube/Republic (**$80,000 / 8.0%**, before Republic's extra 2% securities warrant!). At **$2,000,000**, `dvdnd` (**$42.9k / 2.15%**) saves **$107,000+**!

---

## 4. Sensitivity Analysis: Which Single Cost Dominates?

Breakdown of **Year-1 Total Cost** (`Upfront + Year-1 Ongoing`) on a **$500,000 raise (150 investors)** and **$1,000,000 raise (250 investors)**:

| Cost Bucket | $500k Raise (% of Total Yr-1 Cost $49,416) | $1.0M Raise (% of Total Yr-1 Cost $54,778) | Elasticity / Sensitivity Driver |
|---|---:|---:|---|
| **1. Legal & Regulatory Setup** ($15k–$17.5k) | **30.4% – 35.4%** *(Dominant #1)* | **31.9%** *(Dominant #1)* | **Bespoke cross-border counsel ($40k–$75k) doubles the minimum viable raise from $500k to >$1.2M.** Standardizing one repeatable country template is the single highest-ROI lever. |
| **2. Registrar / Transfer Agent** ($10k setup + $6k/yr) | **32.4%** *(Co-Dominant #1)* | **29.2%** *(Co-Dominant #1)* | Bundling SMEs into a shared multi-compartment SPV or volume-negotiated eWpG/DEEP registrar cuts per-SME cost by 50%–70%. |
| **3. Incremental Statutory Audit** ($8k/yr) | **16.2%** *(0% if already audited!)* | **14.6%** *(0% if already audited!)* | Restricting ICP to SMEs already subject to statutory audit under Directive 2013/34/EU immediately slashes ongoing cost from $16.8k to **$8.8k/yr**. |
| **4. `dvdnd` Flat Fee** ($5k) | **10.1%** | **9.1%** | Doubling `dvdnd`'s fee from $5k to $10k adds only +1.0% on a $500k raise and +0.5% on a $1M raise — high pricing power once legal/registrar templates are productized. |
| **5. Anchor / FX Spreads** (0.50%) | **5.6%** ($2,750) | **10.0%** ($5,500) | Scales linearly with raise size; becomes #2 cost above $2.5M unless using **Circle Mint ($0 USD)** or **EURC** for Euro SMEs. |
| **6. Tax WHT Compliance Ops** ($2.5k/yr) | **5.1%** | **4.6%** | Automated CSV/JSON tax-voucher generation keeps accountant review minimal. |
| **7. Didit KYC + Stellar On-Chain Gas** | **0.34%** ($167 total!) | **0.51%** ($278 total!) | **Completely negligible.** Even a 5× jump in Didit pricing or Stellar XLM price barely moves total raise cost by 0.2%. |

**Headline sensitivity takeaway:** **Off-chain fixed legal + registrar + audit overhead accounts for 78%–85% of total Year-1 cost**, whereas **Stellar + Didit KYC combined account for < 0.6%**.

---

## What This Means for `dvdnd`

1. **Set a strict minimum raise floor of €500,000 and target already-audited SMEs (EU Directive 2013/34/EU medium-sized tier):**
   - Already-audited industrial SMEs eliminate the $8k–$20k incremental audit drag, dropping Year 2+ ongoing overhead to **<$9k/yr (<0.9% on a $1M raise)**.
   - Reject sub-€250k micro-SME raises (where fixed legal/registrar overhead exceeds 12%–30% and replicates Mainvest's failure mode).
2. **Productize standardized legal + registrar templates to compress the #1 cost center:**
   - Cutting bespoke legal structuring from $45k down to a repeatable **$10k–$15k fixed-fee legal package** (one launch jurisdiction first: German eWpG *Genussschein* or French DEEP *obligation*, per `profit-right-legal-form.md`) is worth **100× more** to unit economics than optimizing Soroban gas or Didit cents.
3. **Price `dvdnd`'s flat listing fee at `$5,000–$10,000` (with `$2,500` intro pricing for first 3 pilot SMEs):**
   - At $10,000 flat fee on a $1M raise, `dvdnd` still undercuts Crowdcube/Seedrs/Republic by **>$35,000–$50,000** while preserving non-brokerage flat-fee positioning (Issue #21).
4. **Add Circle EURC support for Eurozone SMEs:**
   - On a €2M raise + 5 years of profit distributions, eliminating 0.50% EUR↔USDC FX spreads saves the SME **€15,000+** in pure ramp friction.

---

## Questions for Counsel

1. **Flat listing fee + legal-bundle structure:** If `dvdnd` negotiates discounted fixed-fee legal ($10k–$15k) and registrar ($5k–$10k) packages with partner law firms/registrars for issuers, must the SME contract and pay those providers directly (rather than `dvdnd` bundling and reselling them) to avoid unauthorized practice of law or broker-dealer/arranger recharacterization?
2. **EU Listing Act €12M prospectus exemption timing:** Confirm exact national transposition dates in DE, FR, CZ, and PT for the harmonized **€12M / €5M prospectus exemption** under [Regulation (EU) 2024/2809 (EU Listing Act)](https://eur-lex.europa.eu/eli/reg/2024/2809/oj) (applicable from **5 June 2026**), which determines whether €1M–€5M raises stay in the ~$15k legal cost tier rather than triggering a $100k+ full EU prospectus.
3. **Minimum ticket & holder cap economics:** Under Reg S / EU exemptions, does setting `min_ticket = €2,500` (or €100,000 wholesale exemption under Prospectus Reg. Art. 1(4)(d)) compress legal costs enough to justify a wholesale-only launch tranche before opening retail tickets?
