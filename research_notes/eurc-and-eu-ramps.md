# Circle EURC on Stellar and EU SEP-24 Ramps for EUR-Earning SMEs

- Date: 2026-12-21
- Jurisdiction scope: EU/EEA (MiCA Title IV e-money tokens and Title V crypto-asset service providers, plus PSD2 where it overlaps), with France (EURC's issuer) and Poland (Mykobo's registration) where they matter. Network scope: Stellar mainnet and testnet.
- Repository scope boundary: the tax side of paying in USDC versus EUR is #25 (open PR #61, `research_notes/cross-border-distribution-tax.md`), and token classification is #18 (`research_notes/share-token-eu-classification.md`). This note does not repeat them. It corrects the statements that Circle lists no EURC on Stellar (`research_notes/unit-economics.md:133`, `research_notes/Stellar private equity dividend platform/anchors_and_ramps.md:12`) and updates the Mykobo entry in the anchors note (line 28).
- Code baseline: `main` at `de6c7b2`. All `path:line` references point there.
- Method: Circle, ESMA, EBA and provider pages were read on 21 December 2026. The licence records, terms and documentation of Crossmint and Bridge, and the other pages listed under "Checked on 22 December" in Sources, were read on 22 December 2026. On-chain and anchor data was fetched between 17:13 and 17:35 UTC on 21 December from Horizon, each anchor's `/.well-known/stellar.toml` and SEP-24 `/info`, and DNS-over-HTTPS (`dns.google`). The exact Horizon queries are in the Sources section. Every number is quoted from a source or computed from those responses. My own readings are marked Interpretation. Where I could not find something, the note says "not published" or "not verified". No fee, limit or depth figure is estimated.

> **Disclaimer:** This is research to frame decisions, not legal advice. Final positions will be reviewed by qualified counsel and confirmed with the providers named.

---

## Short answer

| Question | Answer | Main source |
|---|---|---|
| 1. Is Circle EURC on Stellar, and can an EU SME get it? | Yes. Circle lists EURC on Stellar mainnet and testnet, and about 2.89M EURC is on Stellar (about 0.6% of all EURC). The issuer is Circle Internet Financial Europe SAS, an ACPR e-money institution. On-chain EURC/USDC depth is thin: selling 10,000 EURC costs about 0.17% against the best bid, while 100,000 EURC fills only at prices far below market. Direct minting is through Circle Mint, which Circle says is "not intended for individuals or small institutions". | Circle EURC addresses page; Horizon; Circle help KB0010694 |
| 2. What changes in the code? | The asset is a constructor argument, so the logic change is small, but the contracts cannot be upgraded, so `offering` and `vault` need a new deployment. Storing the company's settlement asset in `registry`, as section 2.2 proposes, means redeploying `registry` too and moving its companies. Keeping `registry` unchanged means putting the asset in per-raise agreement terms in `offering`. Two app-level points matter more than the contracts: the company signs an agreement that says dividends are paid "in USDC" before any raise exists, and dividend amounts are computed from a USD net-profit figure. | `offering/src/lib.rs:155-165`; `vault/src/lib.rs:67,125-127`; `registry/src/lib.rs:111-115,157-184`; `app/src/lib/agreement.ts:20`; `app/src/lib/chain.ts:69-70` |
| 3. Which EU SEP-24 / SEPA ramps are live? | I could not verify a live SEP-24 EUR/SEPA route among the providers checked. Mykobo, which served Circle EURC over SEPA, is down on every primary signal. Commercial APIs come closest. Crossmint (a MiCA CASP and PSD2 payment institution) publishes SEPA and SEPA Instant payouts for USDC or EURC, but enables EUR payouts only from Base by default, so Stellar needs its sign-off. Bridge (Bridge Building S.A., a MiCA CASP and e-money institution) lists EUR over SEPA to and from EURC on Stellar, with virtual IBANs, but its terms prohibit "investment or credit services", so dvdnd's use needs its written approval. Rampy resells Bridge's EURC-on-Stellar to SEPA payout at a published 1.99%. All need confirming for dvdnd's exact flow. | Section 3 |
| 4. What should dvdnd do? | Keep USDC-only behaviour for the MVP. Make the next `offering`/`vault` deployment asset-generic with an allowlist that holds only USDC. Fix the settlement asset per company in the signed agreement and record it in a new `registry`, deployed at the same time. Turn on EURC by governance once a ramp partner is contracted and counsel has answered the questions below. Do not make EURC the default yet. | Section 4 |

---

## 1. Circle EURC on Stellar

### 1.1 Asset details

| Item | Mainnet | Testnet | Source |
|---|---|---|---|
| Asset | `EURC-GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2` | `EURC-GB3Q6QDZYTHWT7E5PVS3W7FUT5GVAFC5KSZFFLPU25GO7VTC3NM2ZTVO` | [Circle EURC contract addresses][circle-eurc-addr] |
| Stellar Asset Contract (SAC) | `CDTKPWPLOURQA2SGTKTUQOWRCBZEORB4BWBOMJ3D3ZTQQSGE5F6JBQLV` | `CCUUDM434BMZMYWYDITHFXHDMIVTGGD6T2I5UKNX5BSLXLW7HVR4MCGZ` | Horizon `/assets`, `contract_id` field. Circle does not publish SAC IDs. |
| Issuer flags | `auth_revocable` true; `auth_required`, `auth_immutable`, `auth_clawback_enabled` false | all four false | Horizon `/accounts/<issuer>` |
| Issuer signers | four weight-1 signers plus a weight-0 master key; thresholds 2/2/2 | not checked | Horizon `/accounts/<issuer>` |
| `home_domain` | `circle.com` | `circle.com` | Horizon |
| Trustlines | 62,545 authorized (not all funded) | 4,593 authorized | Horizon `/assets` |

The mainnet USDC issuer (`ARCHITECTURE.md:37`) has the same flags. With `auth_required` false, holders need no issuer approval to open a trustline or receive EURC. Because `auth_revocable` is true, Circle can freeze a trustline, the same as for USDC. Circle's [stellar.toml][circle-toml] lists EURC with `anchor_asset="EUR"` and "Redeemable through a Circle account at https://circle.com", and has no `regulated` or `approval_server` field. The USDC mainnet SAC, left empty in `app/src/lib/config.ts`, is `CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75` (Horizon `contract_id`).

A Horizon search on `asset_code=EURC` alone returns many look-alike EURC assets from other issuers. The app must pin the issuer, as it already does for USDC (`app/src/lib/stellar.ts:26`).

**Correction to earlier notes.** `unit-economics.md:133` says "Circle lists **no EURC on Stellar**", citing `anchors_and_ramps.md:12`, which says Circle's USDC addresses page lists "no EURC on Stellar". That page indeed lists none, but Circle publishes EURC on a separate page, which has a "Stellar" mainnet row and a "Stellar Testnet" row. Circle's MiCA white paper (section E.2) also names Stellar among nine EURC chains. The other half of line 12 still holds: Circle publishes no Soroban contract IDs.

### 1.2 Supply and liquidity snapshot

Snapshot started 2026-12-21T17:14:07Z. The figures move within minutes: about ten minutes later the EURC/USDC spread was 10.4 bps, and the 100,000 EURC quote was about 45,700 USDC. Treat them as orders of magnitude.

| Measure | Value | Query |
|---|---|---|
| EURC on Stellar | 2,888,055.62 per Circle's supply API (chain `XLM`), out of 482,435,838.75 EURC in total. Horizon's components add up to about 2,887,800: 2,306,503.63 in authorized trustlines, 563,825.67 in Soroban contracts, 6,622.45 in classic AMM pools, 10,468.14 in trustlines authorized only to maintain liabilities, and 379.96 in claimable balances. | [supply API][circle-supply]; [EURC asset][hz-eurc] |
| USDC on Stellar, for comparison | 274,914,616.65 in authorized trustlines and 143,717,574.79 in contracts, across 2,643,568 trustlines | Horizon `/assets` for USDC |
| EURC/USDC order book | best bid 1.0658503, best ask 1.0667899 USDC per EURC, spread about 8.8 bps | [order book][hz-ob-usdc] |
| EURC/XLM order book | spread about 42 bps; under 200 EURC on each side within 1% of mid | [order book][hz-ob-xlm] |
| EURC/USDC trades, 21 Nov to 20 Dec 2026 | 4,393,509 EURC in 220,318 trades, 146,450 EURC a day on average (daily range 37,428–390,797) | [trade aggregations][hz-trades] |
| Sell 10,000 EURC for USDC | 10,640.47 USDC, 0.17% below the best bid | [strict-send][hz-path] |
| Sell 100,000 EURC for USDC | 52,507.40 USDC, about half the value. Near-market bids total roughly 50,000 USDC, and the rest fills against far-off bids. | same query, `source_amount=100000` |
| Largest classic EURC/USDC AMM pool | 937.78 EURC and 999.83 USDC | [liquidity pools][hz-pools] |

Horizon pathfinding covers only the classic order book and classic AMM pools. EURC held in Soroban contracts, some of which may be Soroban AMM liquidity, is not reflected in the path quotes. Interpretation: on-chain EURC/USDC liquidity is enough for retail tickets, but not for converting a whole raise. Large EUR⇄stablecoin conversions belong with Circle Mint or a bank-connected provider, not the Stellar DEX.

### 1.3 Issuer, MiCA status and Circle Mint

- **Issuer.** "Circle France will be the sole issuer of EURC globally, with Circle LLC acting as a reseller for non-EEA based customers" ([KB0011146][kb-france]). Circle Internet Financial Europe SAS, 4 rue de Marivaux, Paris, RCS 953 990 934, ACPR register number 17788 ([EEA Terms §1][eea-terms]; [redemption policy][redemption]).
- **MiCA status.**
  - "EURC ... qualifies as an e-money token under MiCA" ([circle.com/eurc][circle-eurc]).
  - ESMA's interim register of EMT white papers lists Circle Internet Financial Europe SAS (LEI 969500OYUDADGZKCR583) with the EURC white paper, last updated 13/11/2026 ([ESMA EMTWP.csv][esma-emt]).
  - The white paper was notified to the ACPR on 31 May 2024 and amended on 12 September 2024, 24 December 2025 and 13 November 2026 ([white paper][whitepaper]).
  - Circle says it holds a CASP licence from the AMF, granted 24 April 2026 as E2026-005 ([redemption policy][redemption]). ESMA's CASP register records the entity from 23/04/2026 under "Article 60 - Notification", for custody and transfer services only, not for exchanging crypto-assets for funds ([ESMA CASPS.csv][esma-casp]).
- **Redemption.**
  - Holders can redeem at par. "There is no minimum redemption amount" ([EEA Terms §3.4][eea-terms]), and "Circle France will not charge redemption fees for redeeming ... EURC for Euros within the EEA" (§24.12).
  - Retail holders, meaning individuals acting outside their business, redeem through a form, need an EEA IBAN that accepts SEPA, and are told the process "should not take more than 5 business days, unless discrepancies are identified" ([redemption policy §2.3, §4.2][redemption]).
  - Other holders, which includes companies, "shall open a Circle Mint Account to access redemption only service" (§2.1).
- **Who can mint.**
  - "EURC is only available for issuance through the Circle Mint service and it is accessible only to institutions located in supported jurisdictions" ([white paper I.08][whitepaper]).
  - Circle Mint "is designed for businesses and wholesale distributors that mint and redeem large volumes of USDC and EURC. It is not intended for individuals or small institutions" ([KB0010694][kb-docs-fi]).
  - The application asks for "Expected monthly minting volume" and "Active platform users" ([KB0010682][kb-prequal]).
- **KYB.**
  - Documents include IDs of beneficial owners and directors, formation documents, and a physical address (no PO boxes or virtual offices).
  - "[N]otarized copies of IDs and formation documents are required for Circle France and will be requested as needed" ([KB0010691][kb-docs]).
  - The linked bank account "must be in the name of the institution you are representing" ([KB0010766][kb-bank]).
  - All EU/EEA states are on the list of countries Circle supports for fiat ([KB0010688][kb-countries]).
- **Fees and minimums.**
  - Circle "does not charge fees in connection with receiving Supported Currencies into your Circle Mint account", and charges the network fee on outbound transfers ([fee schedule KB0010626][kb-fees]). The schedule's no-fee tokenisation wording covers USD wires. It says nothing either way about EUR deposits.
  - In the EEA, EURC-to-EUR redemption is fee-free and runs on the basic tier, "within approximately 2 business days" (EEA Terms §24.12). Circle's general redemption article describes a paid Express tier at 5 bps on gross redemptions ([KB0010644][kb-redeem]).
  - No minimum mint amount is published.
- **Stellar in Mint.**
  - Circle's [supported chains page][mint-chains] lists EURC on Stellar as chain `XLM`, currency `EUR`, and says Circle-hosted balances are "independent of the chain". Interpretation: a Mint customer can fund in EUR and withdraw EURC directly to a Stellar address.
  - Circle lists SEPA among its real-time deposit rails "in supported regions" ([How minting works][mint-rails]).
  - EURC deposits on Stellar into Mint need the Mint memo ID ([KB0011133][kb-stellar]).
- **Distribution consent.** "[A]ny legal person needs Circle France's written consent before it can offer EURC and/or USDC to the public or seek their admission to trading" ([written consent page][consent]).

Interpretation: an established SME with a few hundred thousand euros a year in flows may not clear Circle Mint's "large volumes" bar, and would still need a redemption-only Mint account to redeem EURC directly with Circle. dvdnd cannot assume each company will mint and redeem through Circle. The realistic options are a ramp provider (section 3), or a regulated partner that has a separate agreement with Circle. A standard Mint account is not enough for that partner, because the [EEA Terms][eea-terms] bar using the services "on behalf of any third party".

**Circle's platform route.** Circle France offers [Digital Asset Accounts][circle-daa] in the EEA, where a platform is the partner and each business customer gets its own account. The docs list EUR bank deposits and withdrawals (IBAN) for EURC, and Stellar among the EURC chains ([currencies and chains][circle-daa-chains]). Retail custody is outside the current EEA scope ([EEA scope][circle-daa-eea]), so it could serve companies but not individual investors. The [partner agreement][circle-daa-terms] sets a monthly minimum fee, with no published amount, and requires insurance that includes at least €5 million per claim for cyber and for professional indemnity. Interpretation: this is the closest Circle route for dvdnd's companies, but the insurance alone may rule it out for a small platform.

---

## 2. Contract and app impact

### 2.1 What the code does today

- **offering.**
  - `Config` holds a single `usdc: Address` and a flat `listing_fee: i128` "in USDC units" (`contracts/contracts/offering/src/lib.rs:155-165`). The constructor sets both (`:289-313`).
  - Every transfer uses `config.usdc`:
    - the listing fee, company → `treasury`, only `if config.listing_fee > 0` (`:355-361`);
    - `invest` (`:470-474`);
    - `finalize` (`:503-507`);
    - `refund` (`:590-594`).
  - `Raise` has no asset field (`:131-152`), and `price` is "USDC units (7 decimals)" (`:139`).
  - `set_listing_fee` changes only the amount (`:717-725`).
- **506(c) thresholds.** `SELF_CERTIFIED_MINIMUM = 200_000 * TOKEN_UNIT` and the 1,000,000 entity minimum (`:43-46`) are compared with the investor's cumulative contribution (`:458-464`, `:795-800`). A current verifier attestation passes on its own, whatever the amount (`:781-792`).
- **Decimals.** `TOKEN_UNIT = 10_000_000`, "Share tokens and USDC both use 7 decimals" (`:41-42`), so `claim_tokens` computes `contribution * TOKEN_UNIT / raise.price` (`:534`). This holds for any classic asset through its SAC, which always uses 7 decimals.
- **vault.**
  - One asset is set in the constructor (`DataKey::Usdc`, `contracts/contracts/vault/src/lib.rs:67`, `:125-127`) and used in `distribute` (`:231-235`) and `claim` (`:270-274`).
  - Pools are already keyed per share token (`:68-71`).
  - `distribute` accepts any signer and does not reference `offering` (`:222-223`).
  - The vault has no `admin`. The constructor takes only `usdc`, and `DataKey` holds only `Usdc`, `Pool`, `PeriodStart` and `Position` (`:66-72`, `:125-127`).
- **Deployment.**
  - None of `offering`, `vault` and `registry` calls `update_current_contract_wasm`, so none can be upgraded in place, and `deployments/testnet.env` records separate `OFFERING_V1`…`V3A` deployments.
  - `scripts/testnet/deploy.sh` deploys the vault first and passes it to the offering constructor (`offering/src/lib.rs:294`). With `REUSE_REGISTRY=1` it keeps the recorded registry (`deploy.sh:8`, `:21-25`), and so its company IDs and KYB hashes.
  - The registry and offering admins are then handed to the timelock (`deployments/evidence.md:128-132`).
  - Each share token's SAC admin is handed to the offering contract that exists when the company creates its raise (`app/src/app/company/raise/page.tsx:98-100`, `app/src/lib/company.ts:99-101`).
  - The registry stores only an opaque `agreement_hash`, `payout_bps` and `period_secs` (`contracts/contracts/registry/src/lib.rs:157-178`), and the offering reads only the owner from it (`offering/src/lib.rs:327-331`).
  - A new registry starts empty, with company IDs from 1 (`registry/src/lib.rs:111-115`). It has no import function: `register` and `sign_agreement` need the owner's signature, and `verify` needs the verifier's (`:125`, `:147`, `:165`).
  - A new offering restarts raise IDs at 1 (`offering/src/lib.rs:312`).
- **app.**
  - **Agreement.** The company signs, at onboarding and before any raise, an agreement whose text says "Dividends are paid in USDC on Stellar" (`app/src/lib/agreement.ts:20`, `app/src/app/company/onboarding.tsx:555-561`). The raise page rebuilds that text and checks it against the on-chain hash (`app/src/app/raise/[id]/page.tsx:251-274`).
  - **Dividend maths and totals.**
    - `netProfit` is "Last full year net profit in USD" (`app/src/lib/chain.ts:69-70`).
    - The dividend page computes the amount due from it (`app/src/app/company/dividend/page.tsx:51-55`) and pays it as USDC units (`:140`).
    - The same figure sizes the suggested raise (`app/src/app/company/raise/page.tsx:72-77`) and the target yield (`app/src/lib/chain.ts:394-399`).
    - The portfolio sums escrow and claimable amounts across raises (`app/src/lib/portfolio.ts:92-100`).
  - **USDC hard-coding.** USDC is fixed in:
    - `app/src/lib/config.ts` (`usdcIssuer`/`usdcSac`);
    - `app/src/lib/stellar.ts:26`;
    - `ops.trustUsdc` (`stellar.ts:279`), which raise creation uses for the company trustline (`app/src/lib/company.ts:110-111`);
    - the trade pair in `app/src/lib/trade.ts`;
    - the fee-sponsor check, which allows only offers "pairing a listed dvdnd share token with USDC" (`app/src/lib/fee-sponsor.ts:109-110`, `:190-198`, default issuer `:216`).
  - **Anchor flow.** The SEP-24 flow uses one anchor domain from `NEXT_PUBLIC_ANCHOR_DOMAIN` (`app/src/lib/anchor.ts:13`), with USDC hard-coded in the request (`:69`) and the withdrawal payment (`:91`).
- **stellar.toml.** `app/src/app/.well-known/stellar.toml/route.ts` emits `[[CURRENCIES]]` only for share tokens. It names USDC in three places:
  - each token's `desc` (`:30`);
  - the served `ORG_DESCRIPTION`, "raise USDC ... and pay USDC dividends" (`:58`);
  - a comment (`:66`).

### 2.2 Minimal change set for USDC or EURC settlement

1. **Bind the asset where the obligation is signed.** Interpretation: because the company agreement promises USDC and is hashed on chain at onboarding, the settlement asset should be chosen at onboarding and written into the agreement text. An allowlist in `offering` cannot tell which allowed asset the company signed for, because the registry stores only the hash. There are two ways to fix this, and they differ in what must be redeployed:
   - **Store it in `registry` (recommended).** `sign_agreement` also stores an immutable `settlement_asset`, and `open_raise` rejects any other asset. Test that rejection. This changes `registry`, which cannot be upgraded, so `registry` has to be redeployed along with `offering` and `vault`. `REUSE_REGISTRY=1` can't be used for that deployment. Item 7 lists the migration.
   - **Keep `registry` unchanged.** `REUSE_REGISTRY=1` still works, and company IDs and KYB hashes stay. The asset then has to come from per-raise agreement terms in `offering`: the company signs them in `open_raise`, and `Raise` stores their hash and the asset. A company that has already signed cannot sign again in the registry (`AlreadySigned`, `registry/src/lib.rs:168`), so for a EURC raise the per-raise terms must expressly replace the "in USDC" clause.

   Interpretation: the registry route is better for mainnet, where nothing is deployed yet (`app/src/lib/config.ts:41`), so there are no companies to move. On testnet, the per-raise route is worth its extra legal text only if keeping the current company records matters. Either way, existing USDC agreements must still rebuild to the same hash.
2. **offering.**
   - Add `settlement_asset: Address` to `Raise`, checked against an allowlist held by the admin and governed by the timelock (for example `DataKey::SettlementAsset(Address) -> i128 listing_fee`).
   - Use it instead of `config.usdc` in `invest`, `finalize`, `refund` and the listing fee.
   - Add it to the `RaiseOpened` event.
   - Add a public `raise_by_token` getter, since `DataKey::TokenRaise` is internal.
3. **506(c).** Choose one of three policies for EURC raises:
   - exclude 506(c) and use Reg S only, so the self-certification minimums never apply;
   - accept verifier attestations only, which means disabling the self-certification branch of `accredited()` for those raises (today a verifier attestation **or** a large enough self-certified amount passes, `offering/src/lib.rs:781-801`);
   - store a per-asset minimum.
   This is a legal decision first (see questions for counsel).

   US investors raise a second issue. The GENIUS Act takes effect on 18 January 2027 ([OCC final rule][genius-occ]). From then, a digital asset service provider may not offer or make available in the US a payment stablecoin from a foreign issuer, unless that issuer can and will comply with US lawful orders ([12 U.S.C. 5902][genius-5902]). EURC's issuer is French. Interpretation: until counsel clears this, limit EURC raises to Reg S.
4. **vault.**
   - Replace `DataKey::Usdc` with `DataKey::Asset(token)`, set once by the offering contract or read from `raise_by_token`, and reject rebinding.
   - Use it in `distribute` and `claim`.
   - Passing the offering into the vault constructor would be circular, because the offering constructor already takes the vault. A one-time `set_offering` initialiser avoids this, but the vault has no `admin` today, so there is nobody to restrict it to. `Vault::__constructor` must also take an `admin`, or a deployer address that can only make this one call. Without that check, anyone could call `set_offering` first and bind the vault to their own contract. `set_offering` must require that address's signature and reject a second call, and `deploy.sh` must pass the address and call it right after deploying `offering`.
   - Interpretation: the deployer-only version is the smaller change, because it leaves the vault with no standing admin.
   - Interpretation: without a per-token asset, a company could pay dividends in a different asset from the one investors paid in.
5. **app.**
   - Replace the USDC constants with a per-network asset map.
   - Add the currency choice to onboarding and the agreement text.
   - State what currency `netProfit` is in, and keep dividend due, suggested raise size and target yield in one currency.
   - Keep portfolio totals separate per currency.
   - Label every amount with the raise's asset.
   - Create the company's and the investor's trustline for that asset.
   - Use the raise's asset in `trade.ts` and in the fee-sponsor check.
   - Make `listingFee()` asset-aware.
   - Give `anchor.ts` per-asset provider discovery and per-asset withdrawal payments.
   - Update the other callers of `open_raise`: `scripts/testnet/demo-company.sh:66-68` and `app/src/lib/company-flow.live.test.ts:56`.
   - If `registry` stores the asset, update the callers of `sign_agreement` too: `app/src/lib/company.ts:58-59`, `app/src/app/company/onboarding.tsx:561`, `app/src/lib/company-flow.live.test.ts:48`, `scripts/testnet/demo-company.sh:47` and `scripts/testnet/demo-personas.mts:70`. `RegistryInterface` in `offering` (`offering/src/lib.rs:57-60`) also needs a way to read the asset.
6. **stellar.toml.**
   - Name each token's payout currency in its `desc`, and make `ORG_DESCRIPTION` currency-neutral.
   - Do not add `[[CURRENCIES]]` entries for USDC or EURC. Interpretation: SEP-1 would allow listing assets an organisation supports, and ROZO lists Circle's, but dvdnd neither issues nor anchors them, and Circle's own stellar.toml already describes them. This is a product choice, not a SEP-1 rule.
   - Update `app/src/lib/stellar-toml.test.ts`.
7. **Redeployment.**
   - Redeploy `offering` and `vault` in either case, and `registry` too if it stores `settlement_asset` (item 1).
   - If `registry` is redeployed:
     - each existing company registers again under a new ID, the verifier records its KYB hash again, and the owner signs the new agreement;
     - the new `offering` must be constructed with the new registry address, and the app's registry address must change (`app/src/lib/config.ts:23`);
     - raises on the old `offering` keep pointing to the old registry and its IDs, so the app must still read it for them.
   - Repeat the timelock handover for `offering`, and for `registry` if it is new.
   - Add the testnet EURC issuer and SAC to `scripts/testnet/common.sh`/`deploy.sh`.
   - Add a treasury EURC trustline, needed only while the EURC listing fee is above zero.
   - Decide whether testnet is reseeded. If it is not, the app must route both reads and transactions to the old offering/vault pair (and the old registry, if replaced) for open escrow, refunds, locked shares and unclaimed dividends, because it uses one configured pair today and raise IDs restart at 1.
   - Add tests: a second SAC, no mixing of assets within a raise, the fee charged in the raise's asset, assets outside the allowlist rejected, one asset per vault token, and `set_offering` refusing a caller without the right signature and a second call.

All of this changes constructors and storage, so it belongs in the next planned redeployment, not a patch.

---

## 3. EU SEP-24 and SEPA ramps on Stellar

Checked 2026-12-21, 17:13–17:35 UTC. The Crossmint and Bridge licences and the Bridge row were checked on 2026-12-22. "Not published" means I found no figure in the provider's public material, not that it is zero.

### 3.1 SEP-24 anchors

| Provider | Entity | Live status (evidence) | Stellar asset | SEP-24 `/info` | Fees, limits, SEPA Instant | KYC | MiCA CASP register |
|---|---|---|---|---|---|---|---|
| Mykobo | MYKOBO sp. z o.o., legal entity code 0001133842, a VASP supervised by Poland's GIFI ([terms][mykobo-terms]); its toml still says "Vilnius, Lithuania" | **Down.** `TRANSFER_SERVER_SEP0024` is `https://stellar.mykobo.co/sep24`, a CNAME to a load balancer that returns NXDOMAIN. The [status page][mykobo-status] headline says all services are online, but lists "MYKOBO Anchor", the dApp and the API gateway at 0.000% uptime. The distribution account `GCY37Q…TKBD` named in its toml made its last customer-sized payouts on 2026-06-30 and was swept and merged on 2026-08-11. | Its toml lists its own legacy `EURC` from `GAQRF3…Z7NM` (12,820 trustlines holding 121,499, plus about 9,200 in contracts, pools and claimable balances). Its EURC payments from 31 May 2026 onward were all in Circle EURC. | No response (DNS failure) | Not published; the site says "No FX conversion fees" | Own, mandatory ([mykobo.co][mykobo-site]) | Not listed |
| Tempo France / NGPES | NGPES Payments SAS (formerly Tempo France) | Legacy Stellar EURT business closed. A legal notice of 28 July 2026 records the "abandon définitif de l'activité crypto associée" ([AL56693][tempo-notice]), and `tempo.eu.com` does not resolve. The new [NGPES platform][ngpes-faq] lists EURC and USDC as assets, and Ethereum, Polygon and Stellar as networks (separately, so EURC on Stellar is not confirmed), and says "Services will become available only upon obtaining the relevant CASP and EMI authorisations". It holds a French payment institution licence. | EURC, USDC (planned; pairing unconfirmed) | none found | 0% EUR⇄EUROF; other services invoiced monthly | Own KYB | Not listed (application pending, per NGPES) |
| MoneyGram Ramps | MoneyGram | Live, but the SEP-24 route is the "Legacy integration path" with allowlisting; new wallets are pointed to a widget ([Stellar guide v1.2][mg-guide]) | USDC only | 200 OK: USDC deposit 15–950, withdraw 15–2,500, `"fee":{"enabled":false}` | Cash pickup, not SEPA | Own, inside its flow | n/a |
| ROZO | ROZO | Live | Circle EURC, `anchor_asset_type = "crypto"` (a cross-chain bridge, no bank rail) | 200 OK: EURC 0.02–10,000; its `/fee` endpoint quoted 1.50 EURC on 100 EURC and the 0.01 "minimum fee" on 0.10 EURC | No fiat | n/a | Not listed |
| Banxa (SEP-24) | EU Internet Ventures B.V. (ESMA lists banxa.com) | SEP-24 toml host `stellar-sep-24.banxa.com` returns Cloudflare error 1016 | — | none | — | — | Listed (AFM, Art. 63, 08/10/2025) |
| Bitnovo, Bitstamp, Kado | — | Listed with a SEPA rail in SDF's [anchor directory][sdf-anchors], but `bitnovo.com` and `www.bitstamp.net` return 404 for `/.well-known/stellar.toml`, and `app.kado.money` returns an app page | not found | none | — | — | not checked |

### 3.2 API and widget ramps (not SEP-24)

| Provider | Entity and register | What is published | Open point |
|---|---|---|---|
| Crossmint | Crossmint Europe S.L., CASP authorised by the CNMV on 26/06/2026 under Art. 63, including "exchange of crypto-assets for funds", passported EU-wide ([ESMA CASPS.csv][esma-casp]). Also a PSD2 payment institution authorised by the Bank of Spain in July 2026, code 6949, for credit transfers (service 3.c). The register adds that it is authorised to operate only with e-money tokens ([Bank of Spain register][bde-crossmint]; [Crossmint announcement][crossmint-psd2]). | Its off-ramp converts "USDC or EURC into fiat" with SEPA and SEPA Instant payouts in 35 SEPA countries, SEPA Instant up to €100,000 per transaction ([countries and rails][crossmint-rails]). Its chain matrix says "Stellar is supported in the EU" for the on-ramp ([supported chains][crossmint-chains]). Its production guide lists only `base` for EUR payouts in `usdc` or `eurc`, and says "Contact us to enable another chain in production" ([going to production][crossmint-prod]). | Stellar EUR payouts need Crossmint to enable them, and I found no published EURC⇄SEPA route on Stellar. The Stellar on-ramp is documented for USDC only ([on-ramp][crossmint-onramp]). EUR virtual IBANs deliver EURC only on Solana and Base ([virtual accounts][crossmint-va]). Production needs a signed order form and KYB. Wirex's EEA crypto services are also provided by Crossmint ([Wirex One terms][wirex-terms]). |
| Bridge | Bridge Building S.A. (Luxembourg), part of [Stripe-owned][stripe-bridge] Bridge. It holds two CSSF authorisations, both dated 29 June 2026: MiCA CASP `N00000012`, including exchange of crypto-assets for funds and transfers ([CSSF][cssf-bridge-casp]), and electronic money institution `W00000024`, for e-money and credit transfers ([CSSF][cssf-bridge-emi]; [Bridge licences][bridge-licences]). | EUR virtual IBANs that convert incoming SEPA payments, and payouts over SEPA and SEPA Instant ([EUR guide][bridge-eur]). Its route table lists EUR over SEPA → EURC on Stellar and back, and says USDC and EURC are the only stablecoins supported for EEA users ([payment routes][bridge-routes]). The minimum is €1, and only third-party deposits from individuals need Bridge's agreement ([limits][bridge-rails]). Its standard order form lists 0.25% per transaction, or 0.50% through a virtual account, plus €2 per virtual IBAN a month, compliance fees and pass-through bank fees. FX and digital-asset trading fees are "Variable", and the initial term is three years ([developer agreement][bridge-dev]). | EUR/SEPA access is through Bridge's sales team. Another Bridge page lists only USDC for Stellar ([fiat payment methods][bridge-fiat]), so confirm EURC on Stellar. **Permitted use is the main risk.** Bridge's EEA terms prohibit using it to undertake or enable "investment or credit services" ([EEA terms][bridge-eea]). Its docs word this more narrowly, as services "provided by Users to third parties via Bridge", and list holding client funds (escrow) as high-risk ([high-risk activities][bridge-highrisk]). Virtual IBAN funds sit in Bridge's master account at Banking Circle, whose policy requires crowdfunding businesses to hold a licence and have a three-year track record ([risk policy][bc-risk]). None of these pages mentions share offerings or dividends by name. |
| Rampy | Rampy Technologies, Inc. (Delaware), a software interface; payments, conversion and KYC in the EEA are by Bridge Building S.A. (row above) ([terms §1][rampy-terms]) | Auto-convert addresses for EURC on Stellar pay out EUR over SEPA at 1.99%, or 1.50% once $25,000 a month is received. The same page prices one-off sells at 1.99% + 1.99 below 500 of the stablecoin sent, and 0.99% + 1.99 from 500 ([auto-convert][rampy]) | Whether Bridge's EEA terms allow use in a fundraising or dividend flow needs written confirmation; no SEP-24. Its EUR deposit accounts list EURC on Ethereum, Base and Solana but not Stellar ([deposit accounts][rampy-deposit]), so on Stellar I found only the off-ramp. Contracting with Bridge directly may cost less (row above). |
| Transak | Transak GmbH, CASP authorised by the Austrian FMA on 10/11/2026 under Art. 63 ([ESMA CASPS.csv][esma-casp]) | Its EU coverage page lists "EURC Buy" on Stellar ([EU coverage][transak-eu]). Its public API lists USDC on Stellar with no KYC country restriction, but puts every EEA country in `kycCountriesNotSupported` for EURC on Stellar ([currency API][transak-api]). | The two Transak sources conflict on EURC; confirm with Transak |
| Wirex | Wirex Ltd; EEA crypto services by Crossmint | Settles Visa card spend in USDC and EURC on Stellar ([SDF press, 2025-11-18][wirex-press]) | The announcement covers card settlement. Wirex's separate BaaS deposit matrix accepts USDC on Stellar but not EURC on Stellar ([deposit networks][wirex-baas]). |

Alfred (alfredpay) is out of scope: its licensed coverage is Latin America and the United States, with no EUR rail ([coverage][alfred]).

### 3.3 What happened to Mykobo

- The "delisted 2026-09-06" in `anchors_and_ramps.md:28` comes from a third-party project's own registry ([stellar-intel #1427][intel]). SDF's [anchor directory][sdf-anchors] still lists "MyKobo" with SEPA.
- The primary evidence shows the Stellar anchor is unavailable:
  - the SEP-24 host does not resolve;
  - the status page shows the anchor at 0.000% uptime;
  - the distribution account's last customer-sized Circle EURC payouts (497.50, 248.75, 403.49 and 24.88) were on 2026-06-30 ([example operation][mykobo-op]);
  - a chain of account merges followed on 2026-08-11 ([merge][mykobo-merge]).
- I found no shutdown announcement. Mykobo's site still advertises ramps.
- **Regulatory context.** Under MiCA Art. 143(3), firms providing crypto-asset services under national law before 30 December 2024 "may continue to do so until 1 July 2026 or until they are granted or refused an authorisation" ([ESMA rulebook][art143]). Member States could shorten that period.
  - The Polish register office says a VASP entry "nie stanowi zezwolenia na prowadzenie działalności regulowanej przez MiCA" (is not an authorisation for MiCA-regulated activity) ([IAS Katowice][ias]).
  - Mykobo is not in ESMA's CASP register.
  - These sources set the deadline. They do not show why Mykobo stopped, and Mykobo has not said.

### 3.4 PSD2 on top of MiCA

A CASP authorisation alone may not cover every EMT service. The EBA's No Action letter EBA/Op/2025/08 (10 June 2025) advises national authorities to treat only a subset of crypto-asset services with EMTs as payment services: transferring EMTs for clients, and custody in wallets that can send to and receive from third parties. Exchanging EMTs for funds is not in the subset (para 23). For that subset, it advises requiring a PSD2 authorisation, or a partnership with a payment service provider, after a transition ending on 2 March 2026. The 2026 opinion sets conditions for continuing while an application is pending, including taking no new clients for those services ([EBA/Op/2025/08][eba-nal]; [EBA/OP/2026/01][eba-nal-end]). A new Payment Services Regulation was signed on 16 December 2026 and awaits publication ([Parliament file][psr]), so recheck this section before launch. Interpretation: for each leg a provider would run for dvdnd, check whether it is a payment service, and if so, the provider's PSD2 licence or PSP partner.

Two of the providers above hold both kinds of authorisation:
- **Crossmint Europe S.L.** is a CNMV CASP and a Bank of Spain payment institution. Its payment licence covers credit transfers and only e-money tokens, so ask who carries out the bank-side euro leg.
- **Bridge Building S.A.** is a CSSF CASP and a CSSF electronic money institution. An EMI may also provide payment services, and its register entry lists credit transfers.

Interpretation: this answers the "is there any PSD2 cover" question for both, which puts them ahead of a CASP-only provider. It does not settle whether each leg of dvdnd's flow falls within the listed services, which needs written confirmation from both. Bridge's CSSF e-money entry lists freedom to provide services in the other 29 EEA countries. Crossmint's payment licence shows no passport: it is absent from the cross-border sheet of the Bank of Spain's register file of 17 December 2026 ([file][bde-file]). A notification may be pending, so ask.

### 3.5 KYC duplication with Didit

Providers handle KYC in different ways:
- **Reliance.** Banxa offers "Identity Reliance" for "regulated entities with their own compliance program", under a prior agreement ([Banxa identity docs][banxa-kyc]).
- **Data import or reliance.** Crossmint lets a platform pass existing KYC data and then runs its own compliance checks. Projects that Crossmint configures for reliance must also send the platform's verification timestamps ([KYC import][crossmint-kyc]).
- **Reliance by approval.** Bridge normally verifies customers itself, but may approve a platform for reliance after reviewing its KYC policies ([KYX reliance][bridge-kyx]).
- **Own KYC.** Mykobo and MoneyGram run their own KYC.

No provider names Didit. Interpretation: plan for a second KYC/KYB with any ramp, and treat Didit reuse as something to negotiate, starting with providers that offer reliance or import. Under the Didit roles described in `research_notes/gdpr-aml-identity-check.md`, dvdnd would also need a lawful basis to share that data.

### 3.6 Other EUR stablecoins

SG-FORGE announced its EUR CoinVertible (EURCV) live on Stellar on 10 March 2026 ([SG-FORGE][sgforge]), and it is in ESMA's EMT register. I found no SEP-24 ramp for it.

---

## 4. Recommendation

**USDC-only behaviour for the MVP, asset-generic code, and EURC by governance once a ramp partner is signed.**

1. **Not EURC by default.**
   - I could not verify a live SEP-24 EUR route on Stellar among the providers checked.
   - The closest providers (Crossmint, and Bridge directly or through Rampy) need a commercial agreement, and confirmation that they handle EURC on Stellar for EEA residents.
   - Circle Mint does not target small companies.
   - EEA investors can buy USDC on Stellar from authorised CASPs today. For EURC on Stellar I found one: Bitpanda GmbH (Austrian FMA, Art. 63, [ESMA CASPS.csv][esma-casp]) lists EURC deposits and withdrawals on Stellar ([limits][bitpanda]). It is an exchange account the investor opens, not a ramp dvdnd can embed, and I did not test it.
2. **Per-company settlement currency is the right target.**
   - EURC is a MiCA EMT, fee-free to redeem for EUR in the EEA, and live on Stellar.
   - For EUR-earning companies it removes the EUR/USD step that #25 identifies in raises and payouts.
   - The asset belongs in the signed company agreement, recorded in the registry and enforced at `open_raise` (section 2.2, item 1). That means redeploying `registry` as well. If `registry` is kept, per-raise terms in `offering` must carry the asset instead.
3. **Do the code work at the next redeploy.** The contracts cannot be upgraded, so redeploy `offering`, `vault` and `registry` together, and ship the allowlist with USDC only. Enabling EURC later is then a timelocked admin call, but only for companies that sign afterwards. A company that already signed for USDC would have to register again under a new ID, unless the new `registry` adds a way to sign again.
4. **Enable EURC when all of the following hold.**
   - A EUR⇄EURC provider is contracted, through SEP-24 or an API. It must hold a MiCA CASP authorisation, plus PSD2 cover for any leg that is a payment service (3.4). Crossmint and Bridge hold both kinds of authorisation.
   - The provider has approved the fundraising and dividend flow in writing.
   - Counsel has answered the written-consent, 506(c) and GENIUS Act questions.
   - The dividend, raise-sizing and yield maths share one defined currency.
5. **Listing fee.** `broker-dealer-ats-risk.md:160` recommends `listing_fee = 0`; if adopted, its currency stops mattering. Otherwise, set a fee per asset in the allowlist rather than converting on chain.

---

## What this means for dvdnd

1. **Correct the earlier notes.**
   - Circle does list EURC on Stellar, on its EURC page. Correct the "no EURC on Stellar" premise in `unit-economics.md:30`, `:39`, `:133` and `unit-economics-model.csv:11`. Add the EURC page next to the USDC page cited at `anchors_and_ramps.md:12`, which is accurate about that page.
   - The EUR conversion costs (raise off-ramp at `unit-economics.md:30`, `:39`; dividend on-ramp at `:61`) stay assumptions. With EURC they become EUR⇄EURC costs. EEA redemption with Circle is fee-free. The only ramp fees I found published for paying out EURC on Stellar over SEPA are Rampy's (1.99% for auto-convert, 0.99% + 1.99 for a one-off sell from 500). Bridge's standard order form lists 0.25% or 0.50% per transaction plus other fees, without naming a chain.
2. **Drop Mykobo** as a production option in `anchors_and_ramps.md`, on the evidence in 3.3, not on "delisted".
3. **Plan the next redeployment** around section 2.2. Start with the agreement text and the currency of the dividend maths, since those decide whether a EURC raise is coherent. Decide early whether `registry` is redeployed (item 1 there), because that sets whether companies must sign up again.
4. **Set the mainnet USDC SAC** in `app/src/lib/config.ts` (`CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75`), after checking it with `stellar contract id asset --asset USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN --network mainnet`.
5. **Ask Bridge first, then Crossmint**, using the partner questions below. Both hold a CASP and a payment or e-money licence, but only Bridge publishes a EUR over SEPA ⇄ EURC on Stellar route. Start with whether Bridge's terms allow dvdnd's flow, because a refusal would also rule out Rampy. Then compare its order-form price with Rampy's published fees. Ask Circle about Digital Asset Accounts for the company side. Transak comes last.
6. **Make no euro on-ramp promise** in `app/src/app/docs/money/page.tsx` until a provider is contracted.

---

## Questions for counsel / anchor partners

**Counsel**
1. If dvdnd's contracts accept EURC for share tokens and pay dividends in EURC, does dvdnd or the issuer "offer EURC to the public" in a way that needs Circle France's written consent (MiCA Art. 48)?
2. Given the EBA's view that some EMT services are payment services (3.4), does routing investor EUR through a ramp into an escrow contract bring dvdnd closer to payment services or crypto-asset services (transfer, custody) than the USDC flow already does?
3. Should EURC raises exclude 506(c) altogether (Reg S only), or use 506(c) with verifier attestation only, or with a per-asset minimum? Does stablecoin consideration meet the March 2025 staff letter's minimum-investment condition (`research_notes/reg-s-506c-in-practice.md:101-112`)? From 18 January 2027, does the GENIUS Act restrict offering EURC raises or paying EURC dividends to US persons?
4. Does paying dividends in EURC rather than USDC change the DAC8 "Electronic Money" analysis in #25 for EU holders?

**Circle**
1. Can an SME below Mint's volume bar redeem EURC received on Stellar through a redemption-only Mint account? What are the onboarding thresholds?
2. Would dvdnd qualify as a partner for Digital Asset Accounts in the EEA? What are the fees and insurance terms, and are raise proceeds and dividend funding allowed?

**Ramp partners (Bridge first, then Crossmint, Rampy, Transak, NGPES, and Mykobo for legacy holders)**
1. Do you support EUR⇄Circle EURC on Stellar, both on-ramp and off-ramp, for EEA residents and for businesses (KYB)?
2. What are your fees, and your per-transaction and monthly limits, for individuals and for businesses? Is SEPA Instant available on both legs?
3. Will you rely on, or import, KYC that dvdnd collects through Didit? Under what agreement?
4. What is your MiCA CASP authorisation (authority, services, passported countries), and your PSD2 licence or PSP partner for EMT payment services?
5. Crossmint: the Bank of Spain register limits your payment institution licence to e-money tokens. Which entity carries out the euro SEPA leg? Is that licence passported outside Spain?
6. Bridge: is EUR over SEPA ⇄ EURC on Stellar live for EEA individuals and businesses, with virtual IBANs in the customer's name? Which order-form rate applies, and what trading fee comes on top? Do the "investment or credit services" ban and Banking Circle's crowdfunding conditions apply to dvdnd or to the companies raising money?
7. Mykobo: is the Stellar anchor discontinued, and how can holders of `EURC-GAQRF3…` redeem?

---

## Sources

Retrieved or queried on 2026-12-21, except the pages under "Checked on 22 December".

**Circle**
- [Circle, EURC contract addresses][circle-eurc-addr]; USDC addresses: https://developers.circle.com/stablecoins/usdc-contract-addresses
- [Circle stellar.toml][circle-toml]
- [Circle, EURC product page][circle-eurc]
- [Circle France, MiCA EURC white paper][whitepaper]
- [Circle, EEA Terms of Use (last updated 7 July 2026)][eea-terms]
- [Circle France, MiCA redemption policy (last updated 15 September 2026)][redemption]
- [Circle, obtaining written consent under MiCA][consent]
- [Circle Mint, supported chains and currencies][mint-chains]
- [Circle Mint, how minting works][mint-rails]
- Circle help: [KB0011146][kb-france], [KB0010694][kb-docs-fi], [KB0010688][kb-countries], [KB0010691][kb-docs], [KB0010682][kb-prequal], [KB0010766][kb-bank], [KB0010626][kb-fees], [KB0010644][kb-redeem], [KB0011133][kb-stellar]
- [Circle supply API][circle-supply]

**Horizon queries (mainnet)**
- [EURC asset][hz-eurc]; EURC issuer: https://horizon.stellar.org/accounts/GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2; testnet: https://horizon-testnet.stellar.org/assets?asset_code=EURC&asset_issuer=GB3Q6QDZYTHWT7E5PVS3W7FUT5GVAFC5KSZFFLPU25GO7VTC3NM2ZTVO
- [EURC/USDC order book][hz-ob-usdc]; [EURC/XLM order book][hz-ob-xlm]; [EURC/USDC trade aggregations][hz-trades]; [strict-send 10,000 EURC → USDC][hz-path]; [EURC liquidity pools][hz-pools]
- Mykobo: [2026-06-30 payout][mykobo-op], [2026-08-11 merge][mykobo-merge]

**Regulators**
- [ESMA interim MiCA register, EMT white papers (CSV)][esma-emt]
- [ESMA interim MiCA register, CASPs (CSV)][esma-casp] (ESMA's MiCA page shows "Last update: 10 December 2026")
- [EBA/Op/2025/08][eba-nal] and [EBA/OP/2026/01][eba-nal-end]
- [MiCA Art. 143, ESMA interactive single rulebook][art143]
- [IAS Katowice, notice to clients of registered VASPs][ias]

**Ramps and anchors**
- Mykobo: [terms][mykobo-terms], [website][mykobo-site], [status page][mykobo-status], stellar.toml https://mykobo.co/.well-known/stellar.toml, DNS https://dns.google/resolve?name=stellar.mykobo.co&type=A
- [SDF anchor directory][sdf-anchors]; [stellar-intel issue #1427 (third-party)][intel]
- [Legal notice AL56693, NGPES Payments SAS][tempo-notice]; [NGPES FAQ][ngpes-faq]
- [MoneyGram Ramps Stellar guide v1.2][mg-guide]; SEP-24 info: https://mgxanchor.moneygram.com/stellarsepservice/sep24/info
- ROZO: https://anchor.rozo.ai/.well-known/stellar.toml, https://anchor.rozo.ai/sep24/info, https://anchor.rozo.ai/sep24/fee?operation=deposit&asset_code=EURC&amount=100
- Banxa: https://stellar-sep-24.banxa.com/.well-known/stellar.toml; [identity and KYC][banxa-kyc]
- Crossmint: [countries and rails][crossmint-rails], [supported chains][crossmint-chains], [going to production][crossmint-prod], [KYC import][crossmint-kyc]
- Rampy: [auto-convert][rampy], [terms][rampy-terms]
- Transak: [EU coverage][transak-eu], [currency API][transak-api]
- Wirex: [SDF press release (2025-11-18)][wirex-press], [Wirex One terms][wirex-terms], [BaaS deposit networks][wirex-baas]
- [alfredpay coverage][alfred]
- [SG-FORGE EURCV on Stellar (2026-03-10)][sgforge]

**Checked on 22 December**
- Bank of Spain: [Crossmint Europe S.L.][bde-crossmint] (the e-money-token limit is under "Aviso"), [payment services register file][bde-file]
- CSSF, Bridge Building S.A.: [CASP][cssf-bridge-casp], [electronic money institution][cssf-bridge-emi]
- Bridge: [non-US licences][bridge-licences], [EEA terms][bridge-eea], [developer agreement][bridge-dev], [EUR guide][bridge-eur], [payment routes][bridge-routes], [fiat payment methods][bridge-fiat], [rail limits][bridge-rails], [high-risk activities][bridge-highrisk], [KYX reliance][bridge-kyx]; [Stripe, Bridge acquisition][stripe-bridge]; [Banking Circle risk policy][bc-risk]
- Crossmint: [PSD2 and MiCA announcement (2026-07-03)][crossmint-psd2], [on-ramp][crossmint-onramp], [virtual accounts][crossmint-va]
- Circle Digital Asset Accounts: [overview][circle-daa], [currencies and chains][circle-daa-chains], [EEA scope][circle-daa-eea], [EEA partner agreement][circle-daa-terms]
- [Rampy deposit accounts][rampy-deposit]; [Bitpanda limits][bitpanda]
- [European Parliament, PSR procedure file][psr]; [OCC, GENIUS Act final rule][genius-occ]; [12 U.S.C. 5902][genius-5902]

[circle-eurc-addr]: https://developers.circle.com/stablecoins/eurc-contract-addresses
[circle-toml]: https://circle.com/.well-known/stellar.toml
[circle-eurc]: https://www.circle.com/eurc
[whitepaper]: https://www.circle.com/legal/mica-eurc-whitepaper
[eea-terms]: https://www.circle.com/legal/eea-terms
[redemption]: https://www.circle.com/legal/mica-redemption-policy
[consent]: https://www.circle.com/legal/obtaining-written-consent-under-mica
[mint-chains]: https://developers.circle.com/circle-mint/references/supported-chains-and-currencies
[mint-rails]: https://developers.circle.com/circle-mint/concepts/how-minting-works
[kb-france]: https://help.circle.com/support/en/circle-france-faqs?id=kb_article_view&sysparm_article=KB0011146
[kb-docs-fi]: https://help.circle.com/support/en/required-documents-for-financial-institutions-opening-a-circle-mint-account?id=support_article_view&sysparm_article=KB0010694
[kb-countries]: https://help.circle.com/support/en/circle-mint-supported-countries-and-regions?id=kb_article_view&sysparm_article=KB0010688
[kb-docs]: https://help.circle.com/support/en/what-documents-are-required-to-apply-for-circle-mint?id=kb_article_view&sysparm_article=KB0010691
[kb-prequal]: https://help.circle.com/support/en/business-requirements-for-circle-mint-application?id=kb_article_view&sysparm_article=KB0010682
[kb-bank]: https://help.circle.com/support/en/information-required-to-link-your-bank-account?id=kb_article_view&sysparm_article=KB0010766
[kb-fees]: https://help.circle.com/support/en/circle-product-fee-schedule?id=support_article_view&sysparm_article=KB0010626
[kb-redeem]: https://help.circle.com/support/en/usdc-eurc-redemption-structure?id=kb_article_view&sysparm_article=KB0010644
[kb-stellar]: https://help.circle.com/support/en/eurc-supported-blockchain-integrations-minting-redemption-faqs?id=kb_article_view&sysparm_article=KB0011133
[circle-supply]: https://api.circle.com/v1/stablecoins
[hz-eurc]: https://horizon.stellar.org/assets?asset_code=EURC&asset_issuer=GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2
[hz-ob-usdc]: https://horizon.stellar.org/order_book?selling_asset_type=credit_alphanum4&selling_asset_code=EURC&selling_asset_issuer=GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2&buying_asset_type=credit_alphanum4&buying_asset_code=USDC&buying_asset_issuer=GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN&limit=200
[hz-ob-xlm]: https://horizon.stellar.org/order_book?selling_asset_type=credit_alphanum4&selling_asset_code=EURC&selling_asset_issuer=GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2&buying_asset_type=native&limit=200
[hz-trades]: https://horizon.stellar.org/trade_aggregations?base_asset_type=credit_alphanum4&base_asset_code=EURC&base_asset_issuer=GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2&counter_asset_type=credit_alphanum4&counter_asset_code=USDC&counter_asset_issuer=GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN&resolution=86400000&start_time=1795219200000&end_time=1797811200000&limit=200
[hz-path]: https://horizon.stellar.org/paths/strict-send?source_asset_type=credit_alphanum4&source_asset_code=EURC&source_asset_issuer=GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2&source_amount=10000&destination_assets=USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN
[hz-pools]: https://horizon.stellar.org/liquidity_pools?reserves=EURC:GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2&limit=200
[mykobo-op]: https://horizon.stellar.org/operations/271691887318945793
[mykobo-merge]: https://horizon.stellar.org/operations/274442586239467521
[esma-emt]: https://www.esma.europa.eu/sites/default/files/2024-12/EMTWP.csv
[esma-casp]: https://www.esma.europa.eu/sites/default/files/2024-12/CASPS.csv
[eba-nal]: https://www.eba.europa.eu/sites/default/files/2025-07/bde8c438-bb3f-4343-a158-f42b7afc9650/EBA%20Op%202025%2008%20%28No-Action%20letter%20on%20PSD2-MICA%20interplay%29.pdf
[eba-nal-end]: https://eba.europa.eu/sites/default/files/2026-02/3b8b6f18-ca26-4ce1-83eb-d060276f3301/Opinion%20on%20the%20end%20of%20the%20NAL%20transition%20period.pdf
[art143]: https://www.esma.europa.eu/publications-and-data/interactive-single-rulebook/mica/article-143-transitional-measures
[ias]: https://www.gov.pl/web/ias-katowice/informacja-dla-klientow-podmiotow-wpisanych-do-rejestru-dzialalnosci-z-zakresu-walut-wirtualnych
[mykobo-terms]: https://terms.mykobo.co/
[mykobo-site]: https://mykobo.co/
[mykobo-status]: https://status.mykobo.co/
[sdf-anchors]: https://anchors.stellar.org/
[intel]: https://github.com/ezedike-evan/stellar-intel/issues/1427
[tempo-notice]: https://mesinfos.fr/consulter-annonces-legales/ile-de-france/75-paris/sas-ngpes-payments-572ebea4d638fce6e571354c651f2d4af03500d5
[ngpes-faq]: https://www.ngpes.com/faq
[mg-guide]: https://xramps.moneygram.com/ops/developer/guides/stellar
[banxa-kyc]: https://docs.banxa.com/products/native-api/docs/how-it-works/identity-kyc
[crossmint-rails]: https://docs.crossmint.com/offramp/supported-countries-and-rails
[crossmint-chains]: https://docs.crossmint.com/introduction/supported-chains
[crossmint-kyc]: https://docs.crossmint.com/offramp/guides/import-user-kyc-data
[rampy]: https://www.rampy.money/auto-convert
[transak-eu]: https://transak.com/eu/crypto-coverage/stable-coins
[transak-api]: https://api.transak.com/api/v2/currencies/crypto-currencies
[wirex-press]: https://stellar.org/press/wirex-and-stellar-go-live-with-dual-stablecoin-visa-settlement-in-usdc-and-eurc-for-7-million-users
[wirex-terms]: https://www.wirexapp.com/legal/one/terms/index.html
[alfred]: https://alfredpay.io/coverage
[sgforge]: https://www.sgforge.com/sgf-eur-coinvertible-on-the-stellar-network/
[crossmint-prod]: https://docs.crossmint.com/offramp/guides/going-to-production
[rampy-terms]: https://www.rampy.money/legal/terms
[wirex-baas]: https://docs.wirexapp.com/docs/global-address-support
[bde-crossmint]: https://app.bde.es/rbe_spa/detalle/12402
[crossmint-psd2]: https://www.crossmint.com/announcement/psd2-mica
[cssf-bridge-casp]: https://edesk.apps.cssf.lu/search-entities/entite/details/7079130?lng=en
[cssf-bridge-emi]: https://edesk.apps.cssf.lu/search-entities/entite/details/7079163?lng=en
[bridge-licences]: https://www.bridge.xyz/legal/licenses/non-us-licenses
[bridge-eur]: https://apidocs.bridge.xyz/get-started/guides/move-money/eur-integration-guide
[bridge-routes]: https://apidocs.bridge.xyz/get-started/introduction/what-we-support/payment-routes
[bridge-fiat]: https://apidocs.bridge.xyz/get-started/introduction/what-we-support/fiat
[bridge-rails]: https://apidocs.bridge.xyz/platform/orchestration/more/rail-specific
[stripe-bridge]: https://stripe.com/newsroom/news/stripe-completes-bridge-acquisition
[bde-file]: https://www.bde.es/f/webbe/SGE/regis/ficheros/es/Registro_ServicioPagos.xlsx
[bridge-eea]: https://www.bridge.xyz/legal/eea-user-terms/bridge-building-s-a
[bridge-dev]: https://www.bridge.xyz/legal/developer-agreement
[bridge-highrisk]: https://apidocs.bridge.xyz/platform/customers/compliance/businesses/highrisk
[bridge-kyx]: https://apidocs.bridge.xyz/platform/customers/compliance/kyx-reliance
[bc-risk]: https://www.bankingcircle.com/risk-appetite-policy/
[crossmint-onramp]: https://docs.crossmint.com/onramp/overview
[crossmint-va]: https://docs.crossmint.com/virtual-accounts/guides/open-a-virtual-account
[circle-daa]: https://developers.circle.com/digital-asset-accounts
[circle-daa-chains]: https://developers.circle.com/digital-asset-accounts/references/supported-currencies-and-blockchains
[circle-daa-eea]: https://developers.circle.com/digital-asset-accounts/concepts/eea-and-mica
[circle-daa-terms]: https://www.circle.com/legal/digital-asset-account-services-agreement-eea
[rampy-deposit]: https://www.rampy.money/deposit-accounts
[bitpanda]: https://www.bitpanda.com/en/limits
[psr]: https://oeil.europarl.europa.eu/oeil/en/procedure-file?reference=2023/0210(COD)
[genius-occ]: https://www.federalregister.gov/documents/full_text/html/2026/10/23/2026-21706.html
[genius-5902]: https://uscode.house.gov/us/usc/t12/s5902/
