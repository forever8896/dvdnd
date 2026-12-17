# Unit Economics of a `dvdnd` Raise

- **Date:** 2026-12-18
- **Jurisdiction scope:** EU industrial SMEs—modeled primarily on **Germany** (Phase 1 launch jurisdiction per `profit-right-legal-form.md`: eWpG bearer *Genussscheine* under EU Prospectus Regulation Art. 3(2) + WpPG § 4 WIB)—with EU-wide comparators (FR, CZ, PT) and optional parallel US Rule 506(c) tranche, settling in Circle USDC on Stellar (`ARCHITECTURE.md`).
- **Companion dataset:** [`research_notes/unit-economics-model.csv`](./unit-economics-model.csv) separates **published statutory/vendor schedules (`basis = sourced`)** from **market and operational estimates (`basis = assumption`)**, with explicit `low_unit_usd` and `high_unit_usd` bounds for every assumption.
- **Repository scope boundary:** Existing repository notes cover Soroban smart-contract architecture and CPU budgets (`ARCHITECTURE.md`), country-level profit-right legal forms (`research_notes/profit-right-legal-form.md`), and Stellar anchors/ramps (`research_notes/Stellar private equity dividend platform/anchors_and_ramps.md`). Note that `profit-right-legal-form.md` explicitly labels its own euro cost figures as **illustrative, unverified market estimates** (Section 3); all legal, registrar, audit, and tax-ops figures carried into this model are therefore tagged `assumption` with explicit low/high ranges.
- **FX conversion assumptions (used solely to express EUR/GBP statutory schedules in USD):** `EUR/USD = 1.08` (sensitivity band `1.03–1.13`) and `GBP/USD = 1.27`.

> **Disclaimer:** This is research to frame decisions, not legal or financial advice. Only rows marked `sourced` come from published fee schedules or statutes; all other rows are `assumption` ranges that must be quoted by local counsel, licensed registrars, and statutory auditors before committing to a live raise.

---

## 1. End-to-End Upfront Cost of One Raise

Under Regulation (EU) 2017/1129 as amended by the **EU Listing Act** ([Regulation (EU) 2024/2809](https://eur-lex.europa.eu/eli/reg/2024/2809/oj)), **Article 1(3) has been deleted**; effective **5 June 2026**, the harmonized **Article 3(2)** prospectus exemption ceiling is **EUR 12,000,000** over 12 months (or **EUR 5,000,000** where a Member State exercises the national option under Article 3(2a)). In **Germany**, any public offer of securities ≥ **EUR 100,000** relying on Article 3(2) still requires a BaFin-permitted *Wertpapier-Informationsblatt* (WIB) under [§ 4 Abs. 1–2 WpPG](https://www.gesetze-im-internet.de/wppg/__4.html) (including [§ 4 Abs. 3a WpPG](https://www.gesetze-im-internet.de/wppg/__4.html) for eWpG electronic securities, up to 4 DIN-A4 pages).

Using the baseline scenario in `unit-economics-model.csv` (German Phase 1 retail public offer; `dvdnd` flat listing fee = **$5,000**; optional $2,500 US Blue Sky state notices included for ≥ $1M raises with a parallel Rule 506(c) tranche):

| Cost Component | Basis | Unit Rate (Low – High) & Primary Reference | $100k (50 inv.) | $500k (150 inv.) | $1.0M (250 inv.) | $2.0M (400 inv.) |
|---|---|---|---:|---:|---:|---:|
| **Legal structuring & exemption** | `assumption` | Standardized EU profit-right terms + corporate resolution + Art. 3(2) exemption memo: **$15,000** *($10k–$25k; bespoke cross-border / dual Reg S + 506(c): $35k–$75k)* — `profit-right-legal-form.md` (unverified market estimate) | $15,000.00 | $15,000.00 | $15,000.00 | $15,000.00 |
| **Germany BaFin WIB publication fee** | `sourced` | [FinDAGebV, Anlage zu § 2 Abs. 1, Tarifstelle 3.2](https://www.gesetze-im-internet.de/findagebv/anlage.html) (*Gestattung eines WIB*, [§ 4 Abs. 1–2 WpPG](https://www.gesetze-im-internet.de/wppg/__4.html)): **EUR 5,923** = **$6,396.84** *(FX band $6,100.69–$6,692.99; updated WIB under § 4 Abs. 8 WpPG = EUR 354 per Tarifstelle 3.5)* | $6,396.84 | $6,396.84 | $6,396.84 | $6,396.84 |
| **US SEC Form D EDGAR filing** *(if 506(c))* | `sourced` | [SEC Form D Instructions](https://www.sec.gov/files/formd.pdf) ([17 CFR § 239.500](https://www.ecfr.gov/current/title-17/chapter-II/part-239/section-239.500)): **$0** federal filing fee | $0.00 | $0.00 | $0.00 | $0.00 |
| **US Blue Sky state notices** *(if 506(c) ≥ $1M)* | `assumption` | Assumed 5 states × $250–$750/state via [NASAA EFD](https://www.efdnasaa.org/): **$2,500** *($1,250–$3,750; $0 for EU-only raises)* | $0.00 | $0.00 | $2,500.00 | $2,500.00 |
| **External DLT registrar / TA setup** | `assumption` | BaFin-licensed eWpG *Kryptowertpapierregisterführer* / French DEEP agent / TA onboarding: **$10,000** *($5k–$15k)* — `profit-right-legal-form.md` (unverified market estimate) | $10,000.00 | $10,000.00 | $10,000.00 | $10,000.00 |
| **`dvdnd` flat listing fee** | `assumption` | Flat fee in `offering.open_raise` (`ARCHITECTURE.md`): modeled at **$5,000** *(policy range $2.5k–$10k)* | $5,000.00 | $5,000.00 | $5,000.00 | $5,000.00 |
| **Didit KYC base check** | `sourced` | [Didit Pricing](https://didit.me/pricing) (checked Dec 2026): Full KYC **$0.33** + Proof of Address **$0.20** + AML Screening **$0.20** = **$0.73/attempt** | $36.50 | $109.50 | $182.50 | $292.00 |
| **Didit retry / drop-off buffer** | `assumption` | Assumed **15%** failed/abandoned attempts *(5%–25% range)* × $0.73 = **$0.11/funded investor** *($0.04–$0.18; combined $0.84/funded investor)* | $5.50 | $16.50 | $27.50 | $44.00 |
| **Investor EUR → USDC on-ramp** | `assumption` | **Investor-borne** in default `dvdnd` wallet flow (`ARCHITECTURE.md`): **$0** issuer cost *(up to 0.75% if issuer subsidizes investor funding)* | $0.00 | $0.00 | $0.00 | $0.00 |
| **Company USDC → EUR raise off-ramp** | `assumption` | **Issuer-borne** conversion of disbursed Stellar USDC proceeds to EUR operating funds: **0.50%** *(0.25%–0.75%)* — Circle Mint USD wire is $0 ([Circle Stellar USDC](https://www.circle.com/multi-chain-usdc/stellar)), but Circle lists **no EURC on Stellar** (`anchors_and_ramps.md`) | $500.00 | $2,500.00 | $5,000.00 | $10,000.00 |
| **Stellar fees & trustline reserves** | `assumption` | Protocol parameters `sourced` ([Stellar Fees & Reserves Docs](https://developers.stellar.org/docs/learn/fundamentals/fees-resource-limits-metering): `100 stroops` base fee, `0.5 XLM` subentry reserve; ~30M CPU `gate` verify per `ARCHITECTURE.md`); USD composite modeled at **$0.20/investor** *($0.05–$0.50)* | $10.00 | $30.00 | $50.00 | $80.00 |
| **TOTAL UPFRONT (Germany baseline incl. WIB)** | `summary` | | **$36,948.84** | **$39,052.84** | **$44,156.84** | **$49,312.84** |
| **Upfront % of Raise (incl. WIB)** | `summary` | | **36.95%** | **7.81%** | **4.42%** | **2.47%** |
| **TOTAL UPFRONT (excl. German WIB)** | `summary` | *e.g., €100k-min wholesale exemption (Art. 1(4)(d)) or non-WIB Member State* | **$30,552.00** | **$32,656.00** | **$37,760.00** | **$42,916.00** |
| **Upfront % of Raise (excl. WIB)** | `summary` | | **30.55%** | **6.53%** | **3.78%** | **2.15%** |
| *Benchmark: Crowdcube Focus (platform fees only)* | `sourced` | *[Crowdcube Help Centre](https://help.crowdcube.com/hc/en-us/articles/206232464-What-fees-does-Crowdcube-charge-for-raising-finance-on-the-platform): 5% success (min £4,995 ≈ $6,344) + 2.5% platform (+ VAT); excl. issuer legal* | *$8,843.65 (8.84%)* | *$37,500.00 (7.50%)* | *$75,000.00 (7.50%)* | *$150,000.00 (7.50%)* |
| *Benchmark: Crowdcube Full Access (platform fees only)* | `sourced` | *[Crowdcube Help Centre](https://help.crowdcube.com/hc/en-us/articles/206232464-What-fees-does-Crowdcube-charge-for-raising-finance-on-the-platform): up to 7% success (min £15,000 ≈ $19,050) + 2.5% platform (+ VAT); excl. issuer legal* | *$21,550.00 (21.55%)* | *$47,500.00 (9.50%)* | *$95,000.00 (9.50%)* | *$190,000.00 (9.50%)* |

> **Separate accounting of the company USDC → EUR off-ramp:** Investors fund their own wallets with USDC (investor-side on-ramp = `$0` to the issuer in the default model, or `+$2,500` at `$500k` / `+$5,000` at `$1M` if the company subsidizes investor ramps at 0.50%). Separately, when `offering` releases funds to the SME, the company receives **Stellar USDC** and must convert it to **EUR** for corporate operating use. While Circle Mint offers `$0` USD wire settlement for KYB'd businesses (`anchors_and_ramps.md`), Circle lists **no EURC on Stellar** ([Circle USDC Contract Addresses](https://developers.circle.com/stablecoins/usdc-contract-addresses)), so an EU SME incurs an assumed **0.50% (0.25%–0.75%)** FX/off-ramp spread (`$2,500` on `$500k`, `$5,000` on `$1M`, `$10,000` on `$2M`).

> **Crowdcube comparison note:** Crowdcube's official fee schedule ([Crowdcube Help Centre](https://help.crowdcube.com/hc/en-us/articles/206232464-What-fees-does-Crowdcube-charge-for-raising-finance-on-the-platform)) charges `5%` success (min `£4,995`) + `2.5%` platform fee for **Focus** raises (own network) and up to `7%` success (min `£15,000`) + `2.5%` platform fee for **Full Access** raises (Crowdcube community), plus applicable VAT on the 2.5% platform fee and annual nominee fees (`£750`/yr Focus or `£1,000`/yr Full Access after the first 12 months). The benchmark rows above show **Crowdcube platform fees alone** (excluding VAT and the issuer's own legal counsel), whereas `dvdnd`'s totals above include **all issuer legal, WIB, registrar, KYC, and off-ramp costs**.

> **Optional US Rule 506(c) accreditation note:** If US accredited investors participate below the SEC's March 2025 high-minimum self-certification thresholds ($200k individual / $1M entity, `ARCHITECTURE.md`), third-party verification adds an assumed **$50–$75 per US investor** ($2,500–$3,750 for 50 US investors).

---

## 2. Ongoing Annual Cost per Company (Year 2+)

In **Germany**, statutory audit obligation is governed by **[§ 316 Abs. 1 HGB](https://www.gesetze-im-internet.de/hgb/__316.html)** read with the size thresholds in **[§ 267 Abs. 1 HGB](https://www.gesetze-im-internet.de/hgb/__267.html)**: a corporation (*Kapitalgesellschaft*, e.g., GmbH or AG) is a **small corporation**—and exempt from mandatory statutory audit—if it does not exceed at least **two of three thresholds** on two consecutive balance-sheet dates ([§ 267 Abs. 4 HGB](https://www.gesetze-im-internet.de/hgb/__267.html)):
- **EUR 7,500,000** balance sheet total (*Bilanzsumme*),
- **EUR 15,000,000** net revenue (*Umsatzerlöse*),
- **50** average annual employees.

*(These German figures implement the maximum Member State uplift allowed under [Delegated Directive (EU) 2023/2775](https://eur-lex.europa.eu/eli/dir_del/2023/2775/oj), amending [Directive 2013/34/EU](https://eur-lex.europa.eu/eli/dir/2013/34/oj), whose base small-undertaking thresholds are EUR 5M balance sheet / EUR 10M turnover.)*

| Ongoing Annual Item | Basis | Unit / Range | $500k (150 inv.) | $1.0M (250 inv.) | Notes & Primary References |
|---|---|---|---:|---:|---|
| **Incremental statutory audit + profit-base cert** | `assumption` | **$8,000/yr** *($8k–$20k; **$0** if already audited)* | $8,000.00 | $8,000.00 | Small German GmbHs below [§ 267 Abs. 1 HGB](https://www.gesetze-im-internet.de/hgb/__267.html) (€7.5M BS / €15M rev / 50 staff) have no statutory audit and must hire an auditor from scratch; medium/large SMEs already audited under [§ 316 Abs. 1 HGB](https://www.gesetze-im-internet.de/hgb/__316.html) incur ~$0–$3k incremental certification cost. |
| **DLT registrar / eWpG register maintenance** | `assumption` | **$6,000/yr** *($6k–$18k/yr)* | $6,000.00 | $6,000.00 | Ongoing BaFin-licensed eWpG registrar / DEEP control agent / TA retainer. |
| **Cross-border WHT filings & tax vouchers** | `assumption` | **$2,500/yr** *($1.5k–$5k/yr)* | $2,500.00 | $2,500.00 | Annual withholding-tax returns and investor tax certificates prepared by local tax counsel. |
| **Company EUR → USDC dividend on-ramp** | `assumption` | **0.50%** *(0.25%–0.75%)* of annual payout *(assumed 10% of raise)* | $250.00 | $500.00 | Converting EUR operating profit into Stellar USDC for `vault.distribute` ($50k payout on $500k raise; $100k payout on $1M raise). |
| **Didit ongoing AML monitoring** | `sourced` | **$0.07/investor/yr** | $10.50 | $17.50 | [Didit Pricing](https://didit.me/pricing) (checked Dec 2026). |
| **Stellar `vault.distribute` + claims gas** | `assumption` | **$5.00/yr** *($1–$15/yr cap)* | $5.00 | $5.00 | `vault.distribute` is `O(1)` (`ARCHITECTURE.md`); conservative USD cap for annual contract calls. |
| **TOTAL ANNUAL (Unaudited Small SME)** | `summary` | | **$16,765.50 / yr** *(3.35% of raise)* | **$17,022.50 / yr** *(1.70% of raise)* | |
| **TOTAL ANNUAL (Already-Audited SME, HGB § 316)** | `summary` | | **$8,765.50 / yr** *(1.75% of raise)* | **$9,022.50 / yr** *(0.90% of raise)* | **Target ICP sweet spot** |

*(For comparison, Crowdcube's ongoing annual nominee fee after Year 1 is `£750/yr` ≈ `$953` for Focus or `£1,000/yr` ≈ `$1,270` for Full Access per [Crowdcube Help Centre](https://help.crowdcube.com/hc/en-us/articles/206232464-What-fees-does-Crowdcube-charge-for-raising-finance-on-the-platform), while equity issuers still pay their own statutory audit and shareholder tax reporting.)*

---

## 3. Minimum Viable Raise Size & Investor Count Assumptions

For an established EU SME comparing `dvdnd` against bank credit or equity crowdfunding, a practical target ceiling is **≤ 7% all-in upfront cost** (ideally **≤ 5%**) and **≤ 2% ongoing annual compliance drag**. Assuming an EU-only raise (no US Blue Sky fees), **$4,000 average ticket** (`investors = raise / $4,000`), **$1.04/investor** combined Didit + Stellar variable cost (`$0.73 + $0.11 + $0.20`), and **0.50%** company USDC → EUR off-ramp spread (total variable rate = **`0.526%`**):

### A. Germany Baseline (including BaFin WIB fee `EUR 5,923` = `$6,396.84`)

| `dvdnd` Flat Fee | Fixed Upfront Base (Legal $15k + WIB $6,397 + Registrar $10k + Fee) | Min. Raise for ≤ 7% Upfront | Min. Raise for ≤ 5% Upfront | Implied Investors (@ $4k avg ticket) | All-In `dvdnd` Beats Crowdcube Full Access 9.5% *(excl. CC legal)* | All-In `dvdnd` Beats Crowdcube Focus 7.5% *(excl. CC legal)* |
|---:|---:|---:|---:|---:|---:|---:|
| **$2,500** | $33,896.84 | **$523,584** | **$757,641** | 131 – 189 | ≥ **$377,723** | ≥ **$486,046** |
| **$5,000** *(base)* | $36,396.84 | **$562,200** | **$813,519** | 141 – 203 | ≥ **$405,581** | ≥ **$521,893** |
| **$10,000** | $41,396.84 | **$639,432** | **$925,276** | 160 – 231 | ≥ **$461,298** | ≥ **$593,588** |

### B. Non-WIB Variant (excluding German WIB, e.g., €100k-min wholesale exemption or non-WIB jurisdiction)

| `dvdnd` Flat Fee | Fixed Upfront Base (Legal $15k + Registrar $10k + Fee) | Min. Raise for ≤ 7% Upfront | Min. Raise for ≤ 5% Upfront | Implied Investors (@ $4k avg ticket) | All-In `dvdnd` Beats Crowdcube Full Access 9.5% *(excl. CC legal)* | All-In `dvdnd` Beats Crowdcube Focus 7.5% *(excl. CC legal)* |
|---:|---:|---:|---:|---:|---:|---:|
| **$2,500** | $27,500.00 | **$424,776** | **$614,662** | 106 – 154 | ≥ **$306,441** | ≥ **$394,322** |
| **$5,000** *(base)* | $30,000.00 | **$463,392** | **$670,541** | 116 – 168 | ≥ **$334,299** | ≥ **$430,169** |
| **$10,000** | $35,000.00 | **$540,624** | **$782,298** | 135 – 196 | ≥ **$390,016** | ≥ **$501,864** |

**Exact floor behavior computed directly from the CSV model (at `$5,000` flat fee, `$4,000` avg ticket):**
- **At `$500,000`:** Upfront cost is **`7.81%`** (`$39,053`) with German WIB and **`6.53%`** (`$32,656`) without WIB; ongoing annual cost is **`3.35%`** unaudited (`1.75%` if already audited under HGB § 316).
- **At `$350,000` (88 investors):** Upfront cost rises to **`10.93%`** (`$38,238`) with German WIB and **`9.10%`** (`$31,842`) without WIB; ongoing annual cost is **`4.77%`** unaudited (`2.48%` already audited).
- **At `$250,000` (63 investors):** Upfront cost rises to **`15.08%`** (`$37,711`) with German WIB and **`12.53%`** (`$31,314`) without WIB; ongoing annual cost is **`6.65%`** unaudited (`3.45%` already audited).
- **At `$100,000` (50 investors):** Upfront cost is **`36.95%`** (`$36,949`) with German WIB and **`30.55%`** (`$30,552`) without WIB; ongoing annual cost is **`16.56%`** unaudited (`8.56%` already audited).
- **Target sweet spot:** **€500,000–€3,000,000** raises (and ideally **≥ €600,000** in Germany when the EUR 5,923 WIB fee applies) from **already-audited mid-sized SMEs**, funded by **125–400 investors** at **$2,500–$10,000 average ticket** (well inside `offering`'s `max_holders <= 2,000` Exchange Act § 12(g) ceiling).
- **Flat-fee advantage at scale:** At **$1,000,000**, all-in `dvdnd` upfront cost including German WIB and US Blue Sky (**$44,157 / 4.42%**) saves **$50,843** vs. Crowdcube Full Access platform fees alone (**$95,000 / 9.50%**, before VAT and issuer legal) and **$30,843** vs. Crowdcube Focus (**$75,000 / 7.50%**). At **$2,000,000**, all-in `dvdnd` (**$49,313 / 2.47%**) saves **$140,687** vs. Crowdcube Full Access (**$190,000 / 9.50%**).

---

## 4. Sensitivity Analysis: Which Single Cost Dominates?

Exact breakdown of **Year-1 All-In Cost** (`Upfront + Year-1 Ongoing`) from `unit-economics-model.csv` for both the **Germany baseline (with WIB)** and **Non-WIB variant**:

| CSV Cost Category | $500k w/ WIB (`$55,818.34`) | $1.0M w/ WIB (`$61,179.34`) | $500k excl. WIB (`$49,421.50`) | $1.0M excl. WIB (`$54,782.50`) | Primary Sensitivity Driver |
|---|---:|---:|---:|---:|---|
| **Registrar / Transfer Agent** ($10k setup + $6k/yr) | **$16,000.00 (28.66%) — #1** | **$16,000.00 (26.15%) — #2** | **$16,000.00 (32.37%) — #1** | **$16,000.00 (29.21%) — #2** | **Largest single CSV bucket at $500k** in both variants. High-end eWpG registrar retainers ($15k setup + $18k/yr = $33k Yr 1) add +$17k immediately. |
| **Legal Counsel & Filings** ($15k @ $500k; +$2.5k Blue Sky @ $1M) | **$15,000.00 (26.87%) — #2** | **$17,500.00 (28.60%) — #1** | **$15,000.00 (30.35%) — #2** | **$17,500.00 (31.94%) — #1** | Edges ahead of Registrar at $1M solely due to optional $2.5k US Blue Sky. **Highest tail risk:** bespoke cross-border counsel ($35k–$75k) pushes the ≤7% floor past $1.0M–$1.5M. |
| **Incremental Statutory Audit** ($8k/yr; $0 if audited) | **$8,000.00 (14.33%) — #3** | **$8,000.00 (13.08%) — #3** | **$8,000.00 (16.19%) — #3** | **$8,000.00 (14.60%) — #3** | Drops to **0%** for German SMEs already exceeding [§ 267 Abs. 1 HGB](https://www.gesetze-im-internet.de/hgb/__267.html) (€7.5M BS / €15M rev / 50 staff) and audited under [§ 316 HGB](https://www.gesetze-im-internet.de/hgb/__316.html). |
| **Regulatory: German BaFin WIB Fee** (EUR 5,923) | **$6,396.84 (11.46%) — #4** | **$6,396.84 (10.46%) — #4** | **$0.00 (0.00%)** | **$0.00 (0.00%)** | Fixed statutory fee ([FinDAGebV Tarifstelle 3.2](https://www.gesetze-im-internet.de/findagebv/anlage.html)); if combined with Legal Counsel as Legal + Regulatory, total is **$21,396.84 (38.33%)** at $500k and **$23,896.84 (39.06%)** at $1M. |
| **`dvdnd` Flat Listing Fee** ($5k) | **$5,000.00 (8.96%) — #5** | **$5,000.00 (8.17%) — #6** | **$5,000.00 (10.12%) — #4** | **$5,000.00 (9.13%) — #5** | Raising `dvdnd`'s flat fee from $5k to $10k adds only +1.00% of raise at $500k and +0.50% at $1M. |
| **Ramps: Company Off-Ramp + Dividend On-Ramp** (0.50%) | **$2,750.00 (4.93%) — #6** | **$5,500.00 (8.99%) — #5** | **$2,750.00 (5.56%) — #5** | **$5,500.00 (10.04%) — #4** | Scales linearly with raise size; overtakes `dvdnd`'s $5k fee at $1M and reaches **$11,000** in Year 1 at $2M ($10k raise off-ramp + $1k dividend on-ramp). Doubles upfront if issuer subsidizes investor funding ramps. |
| **Tax WHT Compliance Ops** ($2.5k/yr) | **$2,500.00 (4.48%) — #7** | **$2,500.00 (4.09%) — #7** | **$2,500.00 (5.06%) — #6** | **$2,500.00 (4.56%) — #6** | Bounded by standardized annual CSV/voucher exports for local tax advisors. |
| **Didit KYC + Stellar On-Chain Gas** | **$171.50 (0.31%) — #8** | **$282.50 (0.46%) — #8** | **$171.50 (0.35%) — #7** | **$282.50 (0.52%) — #7** | **Negligible.** Even a 5× increase in Didit fees or XLM price changes total Year-1 cost by < 2% of total cost (< 0.15% of raise). |

**Exact headline totals matching the CSV:**
- **With German WIB:** Fixed off-chain legal + regulatory (WIB) + registrar + audit overhead accounts for **`81.33%`** of Year-1 cost at `$500k` (`$45,396.84 / $55,818.34`) and **`78.29%`** at `$1.0M` (`$47,896.84 / $61,179.34`). Didit KYC + Stellar gas combined are **`0.31%`** (`$171.50`) at `$500k` and **`0.46%`** (`$282.50`) at `$1.0M`.
- **Without German WIB:** Fixed off-chain legal + registrar + audit overhead accounts for **`78.91%`** of Year-1 cost at `$500k` (`$39,000.00 / $49,421.50`) and **`75.75%`** at `$1.0M` (`$41,500.00 / $54,782.50`). Didit KYC + Stellar gas combined are **`0.35%`** at `$500k` and **`0.52%`** at `$1.0M`.
- **Single dominant item:** At `$500k`, **Registrar (`$16,000`) is the #1 standalone category** ahead of Legal Counsel (`$15,000`), though if German Legal Counsel (`$15,000`) and the BaFin WIB fee (`$6,397`) are grouped together (`$21,397`), Legal + Regulatory is #1. Across the full assumption range, **bespoke legal fees ($35k–$75k) and registrar retainers ($15k setup + $18k/yr)** are the only variables capable of breaking unit economics.

---

## What This Means for `dvdnd`

1. **Enforce a minimum raise floor of €550,000–€600,000 in Germany (or €500,000 in non-WIB / wholesale offerings) and target already-audited SMEs above HGB § 267 Abs. 1:**
   - Because Germany's statutory BaFin WIB fee (`EUR 5,923`) adds `+$6,397` to fixed upfront overhead, a German retail raise needs **~$562k** (at a `$5k` flat fee) to stay at or below `7%` upfront, and **~$814k** to stay at or below `5%`.
   - Focusing first on German GmbHs/AGs that already exceed [§ 267 Abs. 1 HGB](https://www.gesetze-im-internet.de/hgb/__267.html) (€7.5M balance sheet / €15M revenue / 50 employees) and undergo mandatory statutory audits under [§ 316 Abs. 1 HGB](https://www.gesetze-im-internet.de/hgb/__316.html) eliminates the `$8k–$20k/yr` incremental audit drag, cutting ongoing Year 2+ overhead from **$16.8k–$17.0k/yr** down to **$8.8k–$9.0k/yr** (`0.90%` on a `$1M` raise).
2. **Compress Registrar ($16k Yr 1) and Legal ($15k–$75k) before optimizing protocol fees:**
   - Negotiating standardized, volume-tiered pricing with **one** BaFin-licensed eWpG registrar and **one** German securities law firm for a repeatable eWpG *Genussschein* + WIB package yields 100× greater unit-economics impact than optimizing Soroban gas (`$35–$55/yr`) or Didit KYC (`$137–$228/yr`).
3. **Price `dvdnd`'s flat listing fee at `$5,000–$10,000` (with `$2,500` intro pricing for pilot SMEs):**
   - Even at `$10,000` flat fee + German WIB + all issuer third-party costs (`$49,157` at `$1M`), `dvdnd` still undercuts Crowdcube Full Access platform fees alone (`$95,000`, before VAT and issuer legal) by **$45,843** while preserving non-brokerage flat-fee positioning.
4. **Budget explicitly for Eurozone USDC ↔ EUR conversion friction until a Stellar euro stablecoin rail matures:**
   - Because Circle lists **no EURC on Stellar** (`anchors_and_ramps.md`), Eurozone SMEs pay FX/off-ramp spread when converting disbursed USDC proceeds into EUR bank funds (`$5,000` on a `$1M` raise at 0.50%) and again each year when converting EUR profits into USDC for `vault.distribute`. Integrating an institutional EU B2B off-ramp partner (or EUR stablecoin support if Circle later launches Stellar EURC) directly recovers `0.50%+` on every raise ≥ `$1M`.

---

## Questions for Counsel

1. **Direct SME billing vs. bundled legal/registrar pricing:** If `dvdnd` negotiates standardized fixed-fee legal (`$10k–$15k`) and eWpG registrar (`$5k–$10k` setup) rates with partner firms, must each SME contract and pay those providers directly (rather than `dvdnd` bundling them into its listing fee) to avoid unauthorized practice of law or MiFID II placement/arranger recharacterization?
2. **EU Listing Act Art. 3(2) national threshold election (€12M vs. €5M) & WpPG § 4 WIB interplay:** Confirm whether Germany retains the [§ 4 WpPG](https://www.gesetze-im-internet.de/wppg/__4.html) WIB requirement (and the `EUR 5,923` BaFin fee under [FinDAGebV Tarifstelle 3.2](https://www.gesetze-im-internet.de/findagebv/anlage.html)) across the full **EUR 12M** (or **EUR 5M** national option) Art. 3(2) band applicable from **5 June 2026** under [Regulation (EU) 2024/2809](https://eur-lex.europa.eu/eli/reg/2024/2809/oj), and whether a wholesale launch tranche relying on Prospectus Regulation Art. 1(4)(d) (`≥ EUR 100,000` minimum investment per investor) cleanly avoids the WpPG § 4 WIB obligation and fee.
3. **Auditor sign-off on `Distributable Base` under HGB § 316:** For a mid-sized German GmbH already audited under [§§ 267, 316 HGB](https://www.gesetze-im-internet.de/hgb/__316.html), can the existing *Abschlussprüfer* certify the contractual `Distributable Base` (including anti-leakage add-backs per `profit-right-legal-form.md`) as a low-cost agreed-upon procedures (*vereinbarte Untersuchungshandlungen*, ISRS 4400) addendum (`$1k–$3k`) rather than triggering a separate full audit engagement?
4. **Company USDC → EUR off-ramp & MiCA CASP perimeter:** When a German SME converts disbursed Stellar USDC raise proceeds into EUR via a licensed EU CASP / corporate off-ramp (and later converts EUR profits to USDC for `vault.distribute`), does `dvdnd` avoid MiCA CASP authorization so long as `dvdnd` never holds client funds, executes conversions, or takes an FX spread?
