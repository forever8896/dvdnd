# Reg S + Rule 506(c) in Practice for dvdnd

- **Date:** 2026-12-17
- **Jurisdiction scope:** US federal securities law only: the Securities Act of 1933 (Regulation S, Regulation D, Rule 144, Rule 152), the Securities Exchange Act of 1934 (§12(g) and its rules), plus the state notice filings that NSMIA still allows for Rule 506 offerings. Non-US law is out of scope.
- **Issuer assumption:** companies that list through dvdnd's registry lookups (France, Norway, Finland, Czech Republic, Denmark, UK, Estonia, plus GLEIF; `COUNTRY_SOURCE` in `app/src/lib/registries.ts:392`) are organized outside the US. The default case is a **foreign private issuer** with no US trading market. A **US-organized or US-controlled issuer** is treated as a variant wherever the answer changes. The onboarding UI hides the US as a country of incorporation (`app/src/app/company/onboarding.tsx:268`), but `registry.register` accepts any `country` (`contracts/contracts/registry/src/lib.rs:118-124`), so the variant can't be ruled out on-chain.
- **Code baseline:** `main` at `a519c23`. Every statement about dvdnd's behaviour cites a file and line at that commit.
- **Repository scope boundary:** `reports/Stellar private equity dividend platform.md` (line 36) and `research_notes/Stellar private equity dividend platform/zk_wallets_identity.md` (lines 161-179) already cover the Rule 902(k) US-person definition (residence, not nationality) and the general warning about directed selling efforts. This note relies on them and doesn't repeat them. Several topics belong to other issues: EU instrument classification (#18), ECSPR (#19), broker/ATS status of the platform and the §4(b) argument on `/docs/legal` (#21), transfer-agent rules (#22), GDPR/AML retention (#24) and withholding tax (#25). This note touches them only where they constrain a Reg S or 506(c) answer.

> **Disclaimer:** This is research to frame decisions, not legal advice. Final positions must be reviewed by qualified US securities counsel.

---

## Summary

| # | Question | Short answer | Gap in dvdnd today |
|---|---|---|---|
| 1 | Reg S category and flowback | A foreign private issuer with no US trading market fits **Category 1**: no distribution compliance period, no certifications, no legends. Only the offshore-transaction and no-directed-selling-efforts conditions apply. A US-organized or US-controlled issuer falls into **Category 3**: a one-year distribution compliance period, buyer certifications, a legend, stop-transfer, and the securities are "restricted securities" under Rule 905. | `Terms` has no notion of category or domestic issuer. A `RegS` raise gets no lock-up floor (`offering/src/lib.rs:341-343`). Lock-ups run from `deadline`, not from the closing. |
| 2 | 506(c) verification | Didit checks **identity, not accreditation**. Two routes fit an online flow: a third-party verification letter under (c)(2)(ii)(C), or the March 2025 high-minimum route. | The verifier attestation lasts one year (`api/accredit/route.ts:38`) and is reused across issuers, but (C) covers only three months. The self-certification has no expiry and isn't tied to an issuer (`offering/src/lib.rs:405-423`). |
| 3 | Form D, bad actors, states | The issuer files Form D within 15 days of the first sale. Rule 506(d) covers the issuer's directors, officers and 20% voting holders, among others. Each state where a buyer sits gets a notice filing. | dvdnd collects no US state for 506(c) buyers and has no bad-actor step in the company flow. |
| 4 | Is ZK + Didit "reasonable"? | It's a strong basis for **non-US-person status**. It's **not** a basis for the buyer being **outside the US when the order is placed**, which is what "offshore transaction" tests. | No per-order location attestation. `docs/investing/page.tsx:35` says the investor "confirms they are outside the US", but no code collects that. |
| 5 | Rule 144 and §12(g) | Rule 144(d) needs one year from full payment and acquisition, and dvdnd measures from `deadline`. §12(g) triggers at **2,000** holders **or 500 non-accredited**, so unverified Reg S holders count as non-accredited for a domestic issuer. A foreign private issuer is exempt while it has **fewer than 300 US-resident holders**. | `MAX_HOLDERS = 2_000` sits on the trigger rather than below it. There's no counter for non-accredited or US-resident holders. Holders are counted per raise, not per class. |

---

## 1. Regulation S category, distribution compliance period, offering restrictions, flowback

### 1.1 Is the token an "equity security"?

Category selection depends on whether the token is equity or debt. Rule 902(a) defines debt securities as anything that is not an "equity security" under Rule 405 ([17 CFR 230.902(a)](https://www.law.cornell.edu/cfr/text/17/230.902)). Rule 405's definition of equity security expressly includes any "certificate of interest or participation in any profit sharing agreement" ([17 CFR 230.405](https://www.law.cornell.edu/cfr/text/17/230.405)). The Exchange Act's definition, which governs §12(g), has the same wording in Rule 3a11-1 ([17 CFR 240.3a11-1](https://www.law.cornell.edu/cfr/text/17/240.3a11-1)).

A dvdnd token pays a fixed share of net profit (`app/src/lib/agreement.ts`). Even if it is wrapped as one of the participating bonds recommended in `research_notes/profit-right-legal-form.md`, the conservative reading is that it's a **participation in a profit sharing agreement, and so an equity security**. The rest of this note assumes that.

### 1.2 Category 1 vs Category 3

| Step | Rule | Result for dvdnd's default issuer | Result for the variant |
|---|---|---|---|
| Domestic or foreign issuer? | Rule 902(e) treats any issuer other than a foreign government or a **foreign private issuer** (Rule 405) as a "domestic issuer" ([17 CFR 230.902(e)](https://www.law.cornell.edu/cfr/text/17/230.902)). Under the Rule 405 foreign private issuer test (the same test as Exchange Act Rule 3b-4(c), [17 CFR 240.3b-4](https://www.law.cornell.edu/cfr/text/17/240.3b-4)), a foreign-organized company loses that status only if **more than 50% of its voting securities** are held of record by US residents **and** it has US-majority management, more than 50% of its assets in the US, or business administered principally in the US. | A European SME whose voting shares are held locally is a foreign private issuer and so a "foreign issuer". dvdnd tokens are **non-voting**, so selling them to US accredited investors never counts toward the 50% voting test. | A US-organized company, or a European shell controlled and run from the US, is a **domestic issuer**. |
| Substantial US market interest (SUSMI)? | For equity, SUSMI exists only if US exchanges and inter-dealer quotation systems were the single largest market for the class, or carried ≥20% of trading while no single foreign country's markets carried more than 55% (Rule 902(j)(1)). | An unlisted SME's token has no US exchange or inter-dealer trading. The Stellar DEX is neither a US exchange nor an inter-dealer quotation system, so the issuer can reasonably believe at commencement that there is **no SUSMI**. | Not relevant: domestic issuers can't use Category 1 or 2 for equity. |
| Category | Rule 903(b)(1)(i)(A) puts a foreign issuer that reasonably believes there is no SUSMI in Category 1. Rule 903(b)(2) covers equity of *reporting* foreign issuers. Rule 903(b)(3) is the catch-all ([17 CFR 230.903](https://www.law.cornell.edu/cfr/text/17/230.903)). | **Category 1** | **Category 3** (equity of a non-reporting domestic issuer) |

### 1.3 What each category requires

**Category 1:** only the two general conditions of Rule 903(a) apply. The sale must be an **offshore transaction** (Rule 902(h)), and there can be **no directed selling efforts** in the US by the issuer, a distributor, their affiliates or anyone acting for them ([17 CFR 230.903(a)](https://www.law.cornell.edu/cfr/text/17/230.903)). There is no distribution compliance period, no certification, no legend and no stop-transfer requirement. The securities are **not** "restricted securities", because Rule 905 reaches only *domestic* issuers' equity.

**Category 3 equity:** Rule 903(b)(3) adds, on top of Rule 903(a):

1. **Offering restrictions** (Rule 903(b)(3)(i), defined in Rule 902(g)). Each distributor agrees in writing to the Reg S limits. Every offering document used before the end of the compliance period, other than press releases, must state that the securities aren't registered and can't be offered or sold in the US or to US persons without registration or an exemption ([17 CFR 230.902(g)](https://www.law.cornell.edu/cfr/text/17/230.902)).
2. A **one-year distribution compliance period**, cut to six months if the issuer is a reporting issuer (Rule 903(b)(3)(iii)(A)). During it, no offer or sale may be made to, or for the account or benefit of, a US person. The six-month variant came with the 2007 Rule 144 amendments ([Release 33-8869](https://www.sec.gov/files/rules/final/2007/33-8869.pdf)). The period **starts at the later of the first offer and the closing** (Rule 902(f)).
3. **Purchaser certification** that it isn't a US person and isn't buying for one (Rule 903(b)(3)(iii)(B)(*1*)).
4. **Purchaser agreement** to resell only under Reg S, registration or an exemption, and not to hedge except in compliance with the Act (Rule 903(b)(3)(iii)(B)(*2*)).
5. A **legend** on a domestic issuer's securities saying exactly that (Rule 903(b)(3)(iii)(B)(*3*)).
6. **Stop-transfer:** the issuer must be required, by contract or its charter, to refuse to register non-compliant transfers. Where that isn't possible, "other reasonable procedures" such as the legend are acceptable (Rule 903(b)(3)(iii)(B)(*4*)).
7. **Restricted status:** under Rule 905, a domestic issuer's equity sold under Reg S is a "restricted security" under Rule 144. It stays restricted even after an offshore resale under Rule 904 ([17 CFR 230.905](https://www.law.cornell.edu/cfr/text/17/230.905)).

For non-reporting domestic issuers, purchaser certification and legending already applied under the original 1990 rules. The 1998 amendments extended them to the equity of *reporting* domestic issuers, which until then could rely on Category 2 and its 40-day period, and added Rule 905's restricted status (item 7). The reason was abusive "Reg S" placements in which US-company shares sold offshore flowed straight back into the US market after that 40-day period ([Release 33-7505, "Offshore Offers and Sales", 63 FR 9632](https://www.sec.gov/rules/final/33-7505.htm)).

### 1.4 How dvdnd's contract maps to this

- `Exemption::RegS` (`offering/src/lib.rs:103`) carries no category and no domestic-issuer flag (`Terms`, `offering/src/lib.rs:114-128`).
- The only lock-up rule for a Reg S raise is `terms.lockup_until < deadline` → invalid (`offering/src/lib.rs:341`). The one-year floor applies only when `exemption != RegS` (`offering/src/lib.rs:342-343`).
- **Category 1 (default issuer):** a Reg S raise with no lock-up floor is **consistent with Reg S**. Nothing in Category 1 requires a holding period. The gate keeps US persons from ever being authorized (`eligible`, `offering/src/lib.rs:775`), which already goes further than Category 1 requires.
- **Category 3 (variant):** the gate does the substantive work of the "no sales to US persons during the compliance period" rule. Items 3-6 above are missing, though:
  - No buyer certification or resale agreement is signed in `invest` (`offering/src/lib.rs:445-485`).
  - The SEP-1 `conditions` text (`app/src/app/.well-known/stellar.toml/route.ts:31-40`) is the natural place for the legend, but it doesn't contain the Rule 903(b)(3)(iii)(B)(*3*) language.
  - `AUTH_REQUIRED` combined with the offering contract as SAC admin can serve as the "refuse to register transfers" mechanism, but nothing binds the *issuer* to it by contract. Today the contract does it, not the issuer.
  - Eligibility is checked only at `invest`, `release` and `authorize_holder` (`offering/src/lib.rs:464`, `:571`, `:614`). `claim_tokens` checks none and authorizes the trustline on the strength of the earlier `invest` check (`:536-537`). Once a trustline is authorized nothing re-checks it, so a holder who later moves to the US keeps it authorized until the compliance account calls `freeze_holder` (`offering/src/lib.rs:630`). Gate eligibility lapses after `ELIGIBILITY_PERIOD` (one year, `contracts/contracts/gate/src/lib.rs:36`), but the SAC authorization doesn't. During a Category 3 compliance period, a secondary sale to that holder would be a sale to a US person.
- **Start date:** Rule 902(f) starts the compliance period at the *closing*, but dvdnd measures from `deadline`. `finalize` can run before the deadline when the raise is full, which is conservative. It can also run **any time after** it, because anyone may call it and nobody has to (`offering/src/lib.rs:495-497`). In that case the closing is later than `deadline`, and a lock-up measured from `deadline` ends early.

### 1.5 Flowback once secondary trading opens

`RegSAnd506c` is where flowback risk lives. After `lockup_until`, `authorize_holder` accepts anyone who is *either* resident *or* accredited (`offering/src/lib.rs:777`), so a Reg S buyer can sell on the Stellar DEX to a verified US accredited investor.

- **Category 1 issuer:** Reg S places no resale limit on the offshore buyer. US-bound flowback is still judged under the general rule that a buyer who acquires "with a view to" distribution into the US is an underwriter (Securities Act §2(a)(11), [15 U.S.C. 77b](https://www.law.cornell.edu/uscode/text/15/77b)). Reg S is also unavailable for any transaction that, "although in technical compliance", is "part of a plan or scheme to evade" registration (Preliminary Note 2 to Regulation S, [17 CFR Part 230](https://www.ecfr.gov/current/title-17/chapter-II/part-230)). dvdnd's one-year lock-up on the combined exemption, with US buyers limited to verified accredited investors, is a strong answer to the "come to rest offshore" concern. It goes beyond what Category 1 requires.
- **Category 3 issuer:** after the one-year compliance period, the Reg S holder's tokens are still **restricted securities** (Rule 905). A sale to a US person therefore needs its own exemption. Rule 144 works once its one-year holding period has run (see §5). Alternatively, §4(a)(7) ([15 U.S.C. 77d(a)(7), (d)](https://www.law.cornell.edu/uscode/text/15/77d)) requires accredited buyers and, for a non-reporting issuer, specified information, and it prohibits general solicitation. That last condition is hard to square with a public DEX order book.
- **US holder selling offshore:** a 506(c) holder can sell to a non-US holder under Rule 904, but only in an offshore transaction (Rule 904(a), [17 CFR 230.904](https://www.law.cornell.edu/cfr/text/17/230.904)). The Stellar DEX isn't a "designated offshore securities market" under Rule 902(b), so the shortcut in Rule 902(h)(1)(ii)-(iii) isn't available. Each trade has to rely on the buyer's location (§4 below). After year one, a non-affiliate US holder of a non-reporting issuer usually doesn't need Rule 904 at all (Rule 144(b)(1)(ii)).

### 1.6 Directed selling efforts and the public website

- **Combined raises:** a `RegS` tranche run alongside a 506(c) tranche isn't integrated with it. Rule 152(b)(2) codifies that offshore offerings made in compliance with Reg S are not integrated with other offerings ([17 CFR 230.152](https://www.law.cornell.edu/cfr/text/17/230.152); adopted in [Release 33-10884](https://www.sec.gov/files/rules/final/2020/33-10884.pdf)). When the Commission permitted general solicitation under Rule 506(c), it restated its position that concurrent Reg S offerings are not integrated with Rule 506 offerings. It also said that general solicitation in the domestic tranche is not treated as directed selling efforts for the offshore tranche ([Release 33-9415](https://www.sec.gov/files/rules/final/2013/33-9415.pdf), discussion of Regulation S). This means the public 506(c) marketing on dvdnd.app doesn't taint the Reg S tranche of a `RegSAnd506c` raise.
- **Reg S-only raises** get no such cover. The SEC's Internet statement treats an offshore offer on a website as not targeted at the US if the offeror (a) posts a **prominent disclaimer** that the offer is directed only to countries other than the US and (b) uses **procedures reasonably designed to guard against sales to US persons**, for example checking residence before sale. It also expects more precautions from US issuers ([Release 33-7516](https://www.sec.gov/rules/interp/33-7516.htm)).
- dvdnd's gate goes well beyond (b). (a) is missing on Reg S-only raise pages: the raise page offers "Live outside the US? Verify residence instead" (`app/src/app/raise/[id]/page.tsx:448`), which isn't a disclaimer.

---

## 2. Rule 506(c) verification: which methods fit an online flow with Didit

### 2.1 What the rule requires

Rule 506(c)(2)(ii) requires the issuer to take "reasonable steps to verify" that every purchaser is accredited. It then lists **non-exclusive** safe-harbor methods for **natural persons**, all of them subject to the issuer not knowing the person is unaccredited ([17 CFR 230.506(c)(2)(ii)](https://www.law.cornell.edu/cfr/text/17/230.506)):

| Method | What the issuer obtains | Fits dvdnd online? |
|---|---|---|
| (A) Income | IRS forms reporting income (W-2, 1099, K-1, Form 1040) for the two most recent years, plus a written representation about the current year | Only US taxpayers have IRS forms, so non-US accredited buyers can't use it. dvdnd would have to handle tax documents. **Poor fit.** |
| (B) Net worth | Asset statements dated **within the prior three months**, plus a consumer report from a nationwide US consumer reporting agency for liabilities, plus a representation that all liabilities were disclosed | Needs a US credit report, so it doesn't work for non-US buyers. dvdnd would have to handle financial statements. **Poor fit.** |
| (C) Third-party confirmation | Written confirmation from a registered broker-dealer, an SEC-registered investment adviser, a licensed attorney or a CPA that it verified the buyer **within the prior three months** | **Best fit for "any amount" investing.** It's the `verifier` path (`Terms.verifier`, `offering/src/lib.rs:127`; `attest_accredited`, `:426`). |
| (D) Grandfathered | Certification from a person who bought in the same issuer's Rule 506(b) offering before 23 September 2013 | Not applicable. |
| (E) Previously verified | For a person *this issuer* previously verified, a written representation **at the time of sale** that the person still qualifies. Added by [Release 33-10884](https://www.sec.gov/files/rules/final/2020/33-10884.pdf). | Fits repeat raises **by the same company** only. |

Entities have no enumerated method. They fall under the **principles-based** test from the adopting release, which weighs (i) the nature of the purchaser and the type of accredited investor it claims to be, (ii) the amount and type of information the issuer has about it, and (iii) the nature and terms of the offering, **including any minimum investment amount**. The release also says that having a purchaser check a box or sign a form, with nothing else, isn't a reasonable step ([Release 33-9415](https://www.sec.gov/files/rules/final/2013/33-9415.pdf), verification discussion). Rule 506(c) also brings in Rule 502(d), the resale-limitation disclosures and legend discussed in §5.3 (Rule 506(c)(1), [17 CFR 230.506](https://www.law.cornell.edu/cfr/text/17/230.506); [17 CFR 230.502(d)](https://www.law.cornell.edu/cfr/text/17/230.502)).

### 2.2 The March 2025 high-minimum route

On 12 March 2025 the Division of Corporation Finance issued a no-action letter to Latham & Watkins LLP ([staff letter](https://www.sec.gov/rules-regulations/no-action-interpretive-exemptive-letters/division-corporation-finance-no-action/latham-watkins-503c-031225)). The same day it updated the Securities Act Rules C&DIs, Questions 256.35 and 256.36 ([C&DIs](https://www.sec.gov/rules-regulations/staff-guidance/compliance-disclosure-interpretations/securities-act-rules)). The staff accepted that an issuer may treat as reasonable steps a combination of:

1. a minimum investment of **$200,000** for a natural person or **$1,000,000** for a legal entity (the letter treats entities that qualify only through their equity owners under Rule 501(a)(8) separately);
2. **written representations** from the investor that it is accredited **and** that the minimum isn't financed in whole or in part by a third party for the specific purpose of making the investment; and
3. the issuer having **no actual knowledge** of facts showing otherwise.

dvdnd's version:

- Minimums: `SELF_CERTIFIED_MINIMUM` = 200,000 USDC and `ENTITY_SELF_CERTIFIED_MINIMUM` = 1,000,000 USDC (`offering/src/lib.rs:44-46`). They're applied to the investor's cumulative contribution to that raise (`accredited`, `:794-801`, called with `total` from `invest`, `:460-464`). **This matches the letter's amounts.**
- Representations: both are in the statement (`app/src/components/accreditation.tsx:26-41`), and its sha256 goes on-chain through `self_certify` (`offering/src/lib.rs:405-423`). **This matches the letter's content for natural persons and for entities accredited in their own right.** It doesn't for an entity accredited only because all its equity owners are (Rule 501(a)(8)). The entity statement lists that case (`accreditation.tsx:39`), but for it the letter also sets minimums at the level of the owners and asks for representations about how they financed their investment. dvdnd applies only the $1,000,000 entity-level minimum and the entity's own financing representation.
- **Gaps:**
  - The statement is signed **once per wallet, for every issuer, forever**. `DataKey::SelfCertified(investor)` has no raise or issuer in its key, and the event records `until: u64::MAX` (`offering/src/lib.rs:410`, `:420`). The letter's premise is a representation *to the issuer* about *this* investment. A statement signed in 2026 and reused for a different company's raise in 2028 is weak evidence of either.
  - "Investing as an entity" is self-declared (`accreditation.tsx:110-115`). A natural person can sign the individual statement for money that actually belongs to a company, and the contract can't tell.
  - There is **no identity at all** on the US accredited path. Didit runs only for the Reg S credential (`app/src/lib/didit.ts:1-5`). So the issuer can't show it lacked "actual knowledge" of contrary facts about a known person, can't run a bad-actor check on the investor (not required, but relevant to §3), and can't learn the buyer's state for notice filings (§3.3).

### 2.3 What Didit does and doesn't give a 506(c) issuer

Didit's workflow, as dvdnd integrates it, checks the ID document, liveness, face match, proof of address and AML screening (`app/src/lib/didit.ts:2-4`). The decision dvdnd reads has **no income, net-worth or licence fields** (`Decision`, `didit.ts:54-61`). **Didit KYC verifies identity, not accreditation**, and no Rule 506(c)(2)(ii) method is satisfied by it.

What it can add, if it's run on the US path too:

- It makes "no actual knowledge" meaningful, because the issuer knows *who* made the representation.
- It ties a verifier letter under (C) to the same verified person.
- It supplies the US state for notice filings.

### 2.4 The verifier path, compared with Rule 506(c)(2)(ii)(C)

- The testnet stand-in attests for **one year** (`app/src/app/api/accredit/route.ts:38`). The attestation is stored as `Attested(verifier, investor)` with no issuer in the key (`offering/src/lib.rs:433`), so any later raise that names the same verifier accepts it.
- Under (C), the confirmation has to say the verifier checked the buyer **within the prior three months**, measured from the sale.
- As a result, an attestation used 4-12 months after it was issued, or by a different issuer, isn't inside the (C) safe harbor. It falls back to the principles-based test.
- The stand-in itself checks nothing beyond a prior self-certification (`route.ts:1-5`), and it runs only on testnet (`route.ts:14-16`). The production verifier contract is the open item.

---

## 3. Form D, bad-actor checks, state notice filings

### 3.1 Form D (Rule 503)

- **Who files:** the issuer (the company), not dvdnd. The raise page already tells companies this (`app/src/app/company/raise/page.tsx:24`, `:27`).
- **When:** no later than **15 calendar days after the first sale** (Rule 503(a)(1), [17 CFR 230.503](https://www.law.cornell.edu/cfr/text/17/230.503)). The Form D instructions treat the date of first sale as the date the first investor is **irrevocably contractually committed** to invest ([Form D and instructions](https://www.sec.gov/files/formd.pdf)). In dvdnd, `invest` moves USDC into escrow and nothing lets the investor withdraw it while the raise is open (`offering/src/lib.rs:445-485`). The conservative trigger is therefore the **first `Invested` event of a 506(c) buyer**, not `finalize`.
- **Amendments:** required to correct a material mistake, to reflect certain changes, and **annually** while the offering continues (Rule 503(a)(3)).
- **Consequence of not filing:** filing isn't a condition of the exemption. However, a court injunction for failing to file under Rule 503 disqualifies the issuer from Regulation D (Rule 507, [17 CFR 230.507](https://www.law.cornell.edu/cfr/text/17/230.507)).
- **A filing detail specific to dvdnd:** Form D asks for sales compensation recipients. dvdnd charges a flat `listing_fee`, never a percentage (`offering/src/lib.rs:355-361`). How that's reported overlaps with #21.

### 3.2 Bad actors (Rule 506(d) and (e))

**Covered persons** ([17 CFR 230.506(d)(1)](https://www.law.cornell.edu/cfr/text/17/230.506)):

- the issuer, its predecessors and affiliated issuers;
- its directors, executive officers and other officers participating in the offering, and its general partners or managing members;
- beneficial owners of **20% or more of its outstanding voting equity securities, calculated on the basis of voting power**;
- promoters;
- anyone paid, directly or indirectly, for **soliciting purchasers**, together with that person's directors, officers and managing members.

For dvdnd this means the company's directors and officers and its 20%+ voting shareholders. Token holders don't count, because the tokens are non-voting. Whether **dvdnd itself** is a compensated solicitor, which would bring in dvdnd's own officers, depends on whether a flat listing fee is "remuneration for solicitation of purchasers". That belongs with #21 and is listed for counsel below.

**Disqualifying events** (Rule 506(d)(1)(i)-(viii)):

- securities-related criminal convictions within 10 years (5 years for the issuer and its predecessors and affiliated issuers);
- court injunctions within 5 years;
- final orders of state securities, banking or insurance regulators, federal banking agencies, the CFTC or the NCUA;
- SEC disciplinary orders and certain cease-and-desist orders (5 years);
- SRO suspension or expulsion;
- SEC stop orders (5 years);
- USPS false-representation orders (5 years).

The issuer keeps the exemption if it shows it **didn't know and, with reasonable care, couldn't have known** (Rule 506(d)(2)(iv)). Events from before 23 September 2013 don't disqualify, but they must be disclosed to purchasers a reasonable time before sale (Rule 506(e)). The adopting release limited the events to US courts and regulators and **did not include foreign convictions or foreign regulatory orders** ([Release 33-9414](https://www.sec.gov/files/rules/final/2013/33-9414.pdf)). For European issuers, the check is therefore a US-records check of non-US people. It's cheap to run, but it still has to be run.

**dvdnd today:** the company flow collects one "listed director" name (`app/src/app/company/onboarding.tsx:360`, `:518`). There is no step for covered persons, no questionnaire and no record of reasonable care.

### 3.3 State notice filings

- Rule 506 securities are "covered securities", so states can't impose registration or merit review on them (Securities Act §18(b)(4)(F), [15 U.S.C. 77r](https://www.law.cornell.edu/uscode/text/15/77r)).
- States **may** still require a notice filing: a copy of the Form D, a consent to service of process and a fee, "solely for notice purposes" (§18(c)(2)(A)).
- In practice the states take these filings through NASAA's Electronic Filing Depository ([EFD](https://www.efdnasaa.org)). Timing and fees are set state by state, usually keyed to the first sale to a purchaser in that state.
- Reg S sales are made outside the US and trigger no state filing.

**The gap:** a 506(c) buyer in dvdnd is a wallet plus a hashed statement (§2.2). Neither the issuer nor dvdnd learns the buyer's **state**, so the issuer can't tell which states it owes filings to.

---

## 4. Is a ZK proof of non-US residence plus Didit KYC a "reasonable" basis for the offshore-transaction requirement?

### 4.1 What "offshore transaction" asks

Under Rule 902(h)(1), an offer or sale is an "offshore transaction" if it **isn't made to a person in the US**, and either:

- at the time the buy order is originated the buyer **is outside the US**, or
- the seller and anyone acting for it **reasonably believe** that the buyer is outside the US ([17 CFR 230.902(h)](https://www.law.cornell.edu/cfr/text/17/230.902)).

This is a test of **physical location at the order**, not of residence. Residence is the separate "US person" test in Rule 902(k), which matters for Categories 2 and 3 and is covered in `zk_wallets_identity.md:161-165`. Offers and sales specifically targeted at identifiable groups of US citizens abroad are never offshore transactions (Rule 902(h)(3)). The issuer carries the burden of proving the exemption ([SEC v. Ralston Purina Co., 346 U.S. 119, 126 (1953)](https://www.law.cornell.edu/supremecourt/text/346/119)).

### 4.2 What the gate actually establishes

1. Didit approved an ID document, liveness and AML check for this wallet (`didit.ts:104-114`).
2. Residence comes from an approved proof of address, or else a verified residential address on the ID. The testnet-only fallback uses the issuing country (`didit.ts:118-124`). Any US-issued document or US nationality is treated as US (`didit.ts:116`).
3. The circuit proves the credential's country isn't the US (840) or sanctioned (`circuits/residence.circom:90`), that it hasn't expired, and that the proof is bound to the investor's address.
4. The gate marks the wallet eligible for `ELIGIBILITY_PERIOD` = one year (`gate/src/lib.rs:36`).

### 4.3 Assessment

- **As evidence of non-US-person status (Rule 902(k)(1)(i)): strong.** Document- and address-verified residence is more than the self-certification that Category 3 asks for. Treating US nationals as US residents is legally over-inclusive, but it keeps the system well clear of Rule 902(h)(3).
- **As evidence that the buyer is outside the US when the order is placed: not enough on its own.** The proof can be up to a year old, and nothing in `invest` (`offering/src/lib.rs:445-485`) or `authorize_holder` (`:607-626`) records where the buyer is at that moment. A Lisbon resident placing an order from New York holds a valid credential but isn't in an offshore transaction. Reasonable belief is also lost if the seller has contrary signals, such as a US IP address, and ignores them. The investing docs say the investor "confirms they are outside the US (Reg S)" (`app/src/app/docs/investing/page.tsx:35`), and the verification docs say the identity check "gives that basis" (`app/src/app/docs/verification/page.tsx:54`). **No code path collects that confirmation.**
- **For buyers acting for others: incomplete.** A credential belongs to one natural person (one per ID document, `didit.ts:115`). It says nothing about whether that person is buying for a US person's account (Rule 902(k)(1)(iii)-(vii)) or for a US-organized entity (Rule 902(k)(1)(ii)), or for a foreign vehicle formed by US persons to invest in unregistered securities (Rule 902(k)(1)(viii)).
- **Evidence retention conflicts with the issuer's burden of proof.** dvdnd erases the Didit session once the proof is registered (`didit.ts:73-85`; `docs/legal/page.tsx:80-83`). Afterwards neither the issuer nor its compliance account can show *why* it believed a given buyer was non-US. The `profit-right-legal-form.md` note (§2) flags the same erasure for EU registers. Retention policy belongs to #24.

### 4.4 A design that preserves privacy

- **Per-order attestation:** add a `bytes32` argument to `invest` and to `authorize_holder` for Reg S eligibility. It's the hash of a statement the buyer signs in the same transaction:
  - "I am outside the United States now; I am not a US person and not acting for one; I will resell only under Reg S, registration or an exemption."
  - This one signature covers Rule 902(h)(1) at the moment of the order and Rule 903(b)(3)(iii)(B)(*1*)-(*2*) for Category 3.
  - It reveals no identity.
- **Geo screen in the app:** check the IP address against a US geofence when building the transaction and refuse on a US hit. Store nothing but a pass/fail flag. A direct contract call can bypass this, so it supports reasonable belief rather than replacing the signed attestation.
- **Evidence escrow:** before erasing the Didit session, keep a minimal encrypted evidence record (session id, decision status, residence basis, timestamp) readable only by the raise's `compliance` account. That gives the issuer what it needs to carry its burden without dvdnd holding personal data.

---

## 5. Rule 144 holding period vs the on-chain lock-up; §12(g) holder counting

### 5.1 Rule 144

- Securities sold under Rule 506 are "restricted securities" because of Rule 502(d) (Rule 144(a)(3)(ii)). A domestic issuer's equity sold under Reg S is restricted as well (Rule 144(a)(3), via Rule 905) ([17 CFR 230.144](https://www.law.cornell.edu/cfr/text/17/230.144)).
- **Holding period:** for a non-reporting issuer, one year must pass between the **later of acquisition from the issuer** (or an affiliate) and the resale (Rule 144(d)(1)(ii)). For a purchase, the period doesn't begin **until the full purchase price is paid** (Rule 144(d)(1)(iii)). Later holders tack on the prior holding period (Rule 144(d)(1), "the acquiror or any subsequent holder").
- **After the holding period:** a person who isn't an affiliate, and hasn't been one for three months, may resell a non-reporting issuer's securities **without further conditions** (Rule 144(b)(1)(ii)). Affiliates also need current public information (Rule 144(c)(2)), which an unlisted SME rarely publishes. dvdnd's agreement says the company holds no tokens (`app/src/lib/agreement.ts:24`), so affiliate resales shouldn't normally arise.

**How `REG_D_LOCKUP_SECS` compares** (`offering/src/lib.rs:48`, enforced at `:342-343`):

| Issue | dvdnd | Rule 144(d) | Consequence |
|---|---|---|---|
| Start point | `deadline` | Later of payment (at `invest`) and acquisition. Acquisition is at `finalize` at the earliest, because that's when the all-or-nothing condition resolves. | `finalize` before `deadline` (raise full): dvdnd is more conservative. `finalize` **after** `deadline` (anyone may call it, nobody must): the lock-up ends **before** one year from acquisition. |
| Length | 365 × 86,400 s | "one year" | A 365-day period that includes 29 February ends one calendar day early. For example, a deadline of 2027-03-01 plus 365 days is 2028-02-29. |
| Scope | Every holder of the raise, including Reg S buyers in `RegSAnd506c`, with all transfers frozen (`:539-547`) | Resales by US holders through Rule 144; private resales under §4(a)(7) or Rule 144A aren't barred | dvdnd is stricter than the law. That's a defensible policy choice, and it also covers the Category 3 compliance period for combined raises. |
| Reg S-only raise | No floor | Category 1: nothing restricted. Category 3: restricted (Rule 905), but US buyers are excluded by the gate anyway. | Fine for Category 1. For Category 3, add the floor (§1.4) to cover holders who move to the US. |

### 5.2 §12(g): when holders force Exchange Act registration

- **Trigger:** an issuer with **total assets above $10 million** must register a class of equity security within **120 days** after the end of a fiscal year in which that class is held of record by **2,000 persons, or 500 persons who are not accredited investors** (§12(g)(1)(A), [15 U.S.C. 78l(g)](https://www.law.cornell.edu/uscode/text/15/78l); asset threshold in Rule 12g-1, [17 CFR 240.12g-1](https://www.law.cornell.edu/cfr/text/17/240.12g-1)). Rule 12g-1 applies the Rule 501(a) accredited-investor definition, determined as of the last day of the fiscal year.
- **"Held of record"** means each person identified as owner on records kept by or for the issuer (Rule 12g5-1(a), [17 CFR 240.12g5-1](https://www.law.cornell.edu/cfr/text/17/240.12g5-1)). If a form of holding is used primarily to circumvent §12(g), the beneficial owners count instead (Rule 12g5-1(b)(3)). For a token whose issuer-side record is the Stellar ledger, each authorized account is the natural "record holder". dvdnd counts accounts.
- **"Class"** includes all of an issuer's securities of substantially similar character whose holders enjoy substantially similar rights and privileges (§12(g)(5)).
- **Foreign private issuers:** a class is exempt from §12(g) while it has **fewer than 300 holders resident in the US**. US residents are counted under Rule 12g5-1, but broker, bank and nominee accounts are looked through (Rule 12g3-2(a)(1), [17 CFR 240.12g3-2](https://www.law.cornell.edu/cfr/text/17/240.12g3-2)). The Rule 12g3-2(b) exemption needs a foreign primary trading market listing, which an unlisted SME doesn't have.

**Do Reg S holders count?**

- **Domestic issuer (variant):** **yes**, toward both limbs. They count toward the 2,000 total, and unless dvdnd knows them to be accredited they count toward the 500 non-accredited limb. The gate proves residence, not wealth, so **every Reg S holder is effectively non-accredited**. A domestic issuer with more than $10M of assets therefore hits §12(g) at **500 Reg S holders**, long before 2,000.
- **Foreign private issuer (default):** they count toward the §12(g)(1) thresholds. However, the issuer is exempt under Rule 12g3-2(a) as long as **US-resident** holders stay under 300. In a Reg S-only raise, US residents should be close to zero by design. In a `RegSAnd506c` raise, the binding limit is **fewer than 300 accredited-route holders**, not 2,000 total.

**How `MAX_HOLDERS` compares** (`offering/src/lib.rs:49-50`, `:340`, `count_holder` at `:822-832`):

1. **On the trigger, not below it.** "Held of record by 2,000 persons" is met *at* 2,000, and `count_holder` allows the 2,000th holder (`raise.holders >= max_holders` rejects only the 2,001st). The cap should be at most 1,999, and in practice lower, to leave room for record-keeping errors under Rule 12g5-1(a)(1).
2. **Only one counter.** There's nothing for the 500-non-accredited limb (domestic issuers) or the 300-US-resident limb (foreign private issuers). `eligible` already knows which route admitted each holder (`:775-777`), so both counters are cheap to add.
3. **Counted per raise, not per class.** Each raise has its own token and its own `holders` (`:147`, `:183-186`). Two raises by the same company that give substantially similar profit rights are likely one class under §12(g)(5), and their holders add up.
4. **The count only goes up.** `holders` counts accounts *ever* authorized (`:146-147`), so it never falls when someone sells out. That's conservative for §12(g). Commercially, a token stops admitting new buyers once 2,000 distinct accounts have ever held it.

### 5.3 Rule 502(d) legend and disclosures (common to Q2 and Q5)

Rule 506(c) offerings must meet Rule 502(d). The issuer must take reasonable care that purchasers aren't underwriters, shown by reasonable inquiry, **written disclosure before sale** that the securities are unregistered and can't be resold without registration or an exemption, and a **legend** on the document evidencing the securities ([17 CFR 230.502(d)](https://www.law.cornell.edu/cfr/text/17/230.502)).

dvdnd's nearest equivalents are the SEP-1 `conditions` text, which says "Restricted until …" (`stellar.toml/route.ts:39`), and the agreement. Neither contains the Rule 502(d) statement.

---

## What this means for dvdnd

A concrete recommendation, in priority order. Contract changes are in `contracts/contracts/offering/src/lib.rs` unless noted.

1. **Treat foreign private issuer status as a listing precondition, and keep Category 1 as the default.**
   - Add a KYB attestation that the company is a foreign private issuer (Rule 405 test), and record its hash next to `kyb_hash`.
   - Block `country == 840` in `registry.register`, not just in the UI.
   - If dvdnd ever lists domestic issuers, add `domestic: bool` (Category 3) to `Terms`. For those raises, enforce the Category 3 package: lock-up floor, certification, legend, and the issuer's contractual stop-transfer duty.
2. **Measure lock-ups from the closing, not the deadline.**
   - Store `closed_at` in `finalize`.
   - Make `release`, `authorize_holder` and `unfreeze_holder` require `now >= max(lockup_until, closed_at + 366 days)` for any raise that admits accredited buyers, and for Category 3 Reg S raises.
   - Use 366 days, or calendar-year arithmetic, so a 29 February can't shorten the period.
3. **Add a per-order Reg S attestation** (§4.4): a signed hash in `invest` and `authorize_holder` covering location at the order, non-US-person status, not acting for a US person, and the resale agreement. Back it with an app-side US geofence. Fix `docs/investing/page.tsx:35` so the docs describe what the code actually does.
4. **Add a permissionless re-check.** A `deauthorize_if_ineligible(raise_id, holder)` call, callable by anyone, sets the trustline unauthorized once the holder fails the same test as `check_eligible` (`:804-819`), for example because gate eligibility has lapsed. It must keep `check_eligible`'s `met_minimum` exception: called with an amount of 0, `eligible` fails every self-certified 506(c) holder, because the high-minimum check compares that amount with the minimum (`:794-801`). This stops expired or relocated holders from receiving tokens during a compliance period. A holder clears it by proving again.
5. **Rework 506(c) accreditation:**
   - Key `SelfCertified` by `(raise_id, investor)`, or at least `(company_id, investor)`, and record it at the moment of `invest`, so the representation is made to this issuer for this sale.
   - Require verifier attestations to be no older than **90 days** at `invest`, which matches the "prior three months" in (C). Store `attested_at`, and check it as well as `until`.
   - Run Didit on the US accredited path too. Keep nothing but the US **state** (for notice filings) and the identity link that gives "no actual knowledge" its meaning.
   - Production verifiers should be registered broker-dealers, SEC-registered advisers, attorneys or CPAs, as (C) requires.
6. **Add three holder counters, and lower the cap:**
   - `MAX_HOLDERS` ≤ 1,999.
   - A non-accredited counter: Reg S-route holders, capped below 500 for domestic issuers.
   - An accredited-route counter, capped below 300 for foreign private issuers in `RegSAnd506c`.
   - Count per **company and class** (in `registry`, or keyed by `company_id`), not per raise.
7. **Build a compliance checklist into the company raise flow** (`app/src/app/company/raise/page.tsx`):
   - Show the Form D due date as first 506(c) `Invested` event + 15 days, and the annual amendment date.
   - List the states of 506(c) buyers for EFD notice filings.
   - Add a Rule 506(d) questionnaire for each covered person, with its hash recorded on-chain as evidence of reasonable care.
8. **Fix the legends and disclosures:**
   - Add Rule 502(d) and (for Category 3) Rule 903(b)(3)(iii)(B)(*3*) language to the SEP-1 `conditions` and to the agreement text.
   - Add a Release 33-7516 disclaimer ("not offered in the United States or to US persons") on Reg S-only raise pages.
9. **Correct `/docs/legal`:**
   - Line 72: §12(g) triggers at 2,000 holders **or 500 non-accredited**, only above $10M in assets, and foreign private issuers have the 300-US-holder exemption.
   - Line 73: the Reg S flowback answer depends on the category.
   - Lines 80-83: describe what evidence the issuer keeps.

---

## Questions for counsel

1. **Instrument:** if the profit right is issued as a participating bond (see `profit-right-legal-form.md`), is it an equity security under Rule 405 and Rule 3a11-1 ("participation in any profit sharing agreement"), or a debt security under Rule 902(a)? The answer changes the Category 2/3 analysis and whether §12(g) applies at all.
2. **SUSMI:** can an issuer whose only market is the Stellar DEX "reasonably believe" there is no substantial US market interest when US accredited wallets can trade there after the lock-up? Does US participation on a non-US, non-exchange venue ever count toward Rule 902(j)?
3. **Acquisition date:** for Rule 144(d) and the start of the Rule 902(f) compliance period, when is a dvdnd token "acquired"? The candidates are the escrow deposit (`invest`), the success of the all-or-nothing condition (`finalize`), or the mint (`claim_tokens`).
4. **High-minimum route:** does a wallet-level representation signed once satisfy the Latham letter, or must it be made to each issuer at each sale? Does an anonymous wallet's representation support the "no actual knowledge" condition at all? Does dvdnd's single $1,000,000 entity minimum match the letter's handling of Rule 501(a)(8) entities?
5. **Verifier reuse:** can a production verifier's letter be addressed to "any issuer on dvdnd" and reused across issuers within 90 days under Rule 506(c)(2)(ii)(C)? Or must each confirmation name the issuer?
6. **Form D:** does the first irrevocable escrow deposit in an all-or-nothing raise fix the "date of first sale"? Should Reg S sales in a `RegSAnd506c` raise appear in the Form D offering amounts?
7. **dvdnd as covered person:** is a flat listing fee, paid by the company whether or not anything is sold, "remuneration for solicitation of purchasers" under Rule 506(d)(1)? If so, dvdnd's own officers become covered persons. (This overlaps with #21.)
8. **Reasonable belief:** is a signed per-order "I am outside the US" attestation plus an IP geofence enough for Rule 902(h)(1)? Or must a Didit-grade signal be refreshed for each order?
9. **Evidence retention:** what minimum record must the issuer keep to carry its burden of proving the exemption (Ralston Purina)? Can it be held encrypted by the raise's compliance account rather than by dvdnd? (Coordinate with #24.)
10. **§12(g) "class" and "record holder":** are successive raises by the same company one class under §12(g)(5)? Is each Stellar account a separate holder of record under Rule 12g5-1, including smart-contract accounts such as the dividend vault, which holds locked tokens for many investors? Or does the issuer have to look through?
11. **Stop-transfer:** for a Category 3 issuer, does `AUTH_REQUIRED` with the offering contract as SAC admin satisfy Rule 903(b)(3)(iii)(B)(*4*)? Or must the issuer's charter or a contract with its transfer agent impose the duty? (This overlaps with #22.)
12. **§4(a)(7) on a DEX:** can US holders use §4(a)(7) for resales in year one, given its ban on general solicitation and that DEX order books are public?

---

## Verification status

This note was written in an environment without outbound web access. Rule text was taken from the codified regulations and statutes listed below. Links use the stable URL patterns of the Cornell LII CFR and US Code mirrors and of sec.gov. Before a reviewer relies on the following items, they should re-open the live source and check the exact wording and pinpoint:

- the numbers of the C&DIs issued with the Latham & Watkins staff letter of 12 March 2025 (256.35 and 256.36), and the exact owner-level minimums and representations the letter sets for Rule 501(a)(8) entities;
- the exact sentence in Release 33-9415 saying that Rule 506(c) general solicitation isn't directed selling efforts for a concurrent Reg S offering;
- Release 33-9414's statement that foreign convictions and orders aren't disqualifying events;
- the paragraph numbers of Rule 144(a)(3) for Reg S domestic equity, and the wording of Rule 12g-1 on when accredited status is determined;
- the Federal Register citation and link for Release 33-6863 (below).

---

## Primary sources index

**Securities Act rules (17 CFR Part 230)**

- Regulation S, Rules 901-905 and Preliminary Notes: https://www.law.cornell.edu/cfr/text/17/230.901 ; https://www.law.cornell.edu/cfr/text/17/230.902 ; https://www.law.cornell.edu/cfr/text/17/230.903 ; https://www.law.cornell.edu/cfr/text/17/230.904 ; https://www.law.cornell.edu/cfr/text/17/230.905 ; https://www.ecfr.gov/current/title-17/chapter-II/part-230
- Rule 152 (integration): https://www.law.cornell.edu/cfr/text/17/230.152
- Rule 405 (equity security; foreign private issuer): https://www.law.cornell.edu/cfr/text/17/230.405
- Regulation D, Rules 501, 502, 503, 506, 507: https://www.law.cornell.edu/cfr/text/17/230.501 ; https://www.law.cornell.edu/cfr/text/17/230.502 ; https://www.law.cornell.edu/cfr/text/17/230.503 ; https://www.law.cornell.edu/cfr/text/17/230.506 ; https://www.law.cornell.edu/cfr/text/17/230.507
- Rule 144: https://www.law.cornell.edu/cfr/text/17/230.144
- Form D and General Instructions: https://www.sec.gov/files/formd.pdf

**Exchange Act rules (17 CFR Part 240)**

- Rule 3a11-1 (equity security): https://www.law.cornell.edu/cfr/text/17/240.3a11-1
- Rule 3b-4 (foreign private issuer): https://www.law.cornell.edu/cfr/text/17/240.3b-4
- Rules 12g-1, 12g3-2, 12g5-1: https://www.law.cornell.edu/cfr/text/17/240.12g-1 ; https://www.law.cornell.edu/cfr/text/17/240.12g3-2 ; https://www.law.cornell.edu/cfr/text/17/240.12g5-1

**Statutes**

- Securities Act §2(a)(11), §4(a)(7) and §4(d), §18(b)(4)(F) and §18(c)(2): https://www.law.cornell.edu/uscode/text/15/77b ; https://www.law.cornell.edu/uscode/text/15/77d ; https://www.law.cornell.edu/uscode/text/15/77r
- Exchange Act §12(g): https://www.law.cornell.edu/uscode/text/15/78l

**SEC releases and staff guidance**

- Release 33-6863 (1990, adopting Regulation S), 55 Fed. Reg. 18306 (2 May 1990): https://www.govinfo.gov/content/pkg/FR-1990-05-02/pdf/FR-1990-05-02.pdf
- Release 33-7505 (1998, Offshore Offers and Sales: Category 3 extended to reporting domestic issuers' equity, Rule 905), 63 FR 9632: https://www.sec.gov/rules/final/33-7505.htm
- Release 33-7516 (1998, Internet offers offshore): https://www.sec.gov/rules/interp/33-7516.htm
- Release 33-8869 (2007, Rule 144 amendments; six-month Category 3 period for reporting issuers): https://www.sec.gov/files/rules/final/2007/33-8869.pdf
- Release 33-9414 (2013, bad-actor disqualification): https://www.sec.gov/files/rules/final/2013/33-9414.pdf
- Release 33-9415 (2013, Rule 506(c) and verification): https://www.sec.gov/files/rules/final/2013/33-9415.pdf
- Release 33-10884 (2020, Rule 152 integration framework; Rule 506(c)(2)(ii)(E)): https://www.sec.gov/files/rules/final/2020/33-10884.pdf
- Latham & Watkins LLP, no-action letter (12 March 2025): https://www.sec.gov/rules-regulations/no-action-interpretive-exemptive-letters/division-corporation-finance-no-action/latham-watkins-503c-031225
- Securities Act Rules C&DIs (Questions 256.35-256.36): https://www.sec.gov/rules-regulations/staff-guidance/compliance-disclosure-interpretations/securities-act-rules

**Case law**

- SEC v. Ralston Purina Co., 346 U.S. 119 (1953): https://www.law.cornell.edu/supremecourt/text/346/119

**Filing system (pointer only)**

- NASAA Electronic Filing Depository: https://www.efdnasaa.org
