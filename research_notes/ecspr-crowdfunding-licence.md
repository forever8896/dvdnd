# The EU Crowdfunding Licence (ECSPR) as a Route for dvdnd

- Date: 2026-12-17
- Jurisdiction scope: EU level (Regulation (EU) 2020/1503 "ECSPR", read with MiFID II, MiCA and the DLT Pilot Regime), and national authorisation in Belgium (FSMA), the Netherlands (AFM) and France (AMF).
- Repository scope boundary: `research_notes/profit-right-legal-form.md` (#23) already covers which national legal form the profit right should take and defers the ECSPR licence question to this issue. This note does not repeat that work. It uses its conclusion (profit-linked bonds or Genussscheine issued as securities, not bare contracts) as the starting point. Whether the token is a MiFID financial instrument in general is #18, broker/ATS risk is #21, transfer-agent rules are #22, GDPR/AML is #24 and tax is #25. This note only touches those where the ECSPR answer depends on them.
- Method: EU law was read on EUR-Lex (the original OJ text and the EUR-Lex amendment history). Quotes from web pages (EUR-Lex, the ESMA Q&A tool, the FSMA, AFM and AMF sites, the Dutch official journals, GitHub and the Stellar docs) were checked character by character against the live page between 16 and 17 December 2026. Quotes from PDFs (ESMA guidelines, trading venue Opinion, market report and compliance table, the AMF guides, the Belgian bill and Royal Decree, the Council document) were checked by exact phrase search in the PDF text. ESMA Q&As are cited by their ID in ESMA's Q&A tool, with the old number from the ECSPR Q&A document in brackets where there is one. Where a statement is my reading of a text and not what the text says, it is marked Interpretation. If I could not find a figure in an official source, the note says so instead of estimating. The Prospectus Regulation and Regulation (EU) 2024/2809 quotes added on 19 December 2026 were checked character by character against copies of the EUR-Lex pages saved from a browser that day.

> **Disclaimer:** This is research to frame decisions, not legal advice. Final positions will be reviewed by qualified counsel.

---

## Short answer

| Question | Answer | Main source |
|---|---|---|
| Can dvdnd use the ECSPR at all? | Only for raises up to EUR 5,000,000 per company over 12 months. A raise above that is outside the Regulation as a whole, so the top of the EUR 1-8M range used in issue #18 cannot use it. | ECSPR Art. 1(2)(c); ESMA_QA_2437 |
| Is a profit-participation token admissible? | Yes if the right is a transferable security (for example a profit-linked bond). A bare contractual profit share is not an "admitted instrument" (shares only) or an ECSPR "loan", so it only qualifies if it is negotiable enough to be a transferable security, which is the #18 question. | ECSPR Art. 2(1)(b), (m), (n); MiFID II Art. 4(1)(44) |
| Can it be a Stellar token? | Nothing in the ECSPR forbids it, but the ECSPR does not mention DLT either. MiFID II counts instruments "issued by means of distributed ledger technology" as financial instruments, and ESMA says the technical format does not change the classification. | MiFID II Art. 4(1)(15) as amended by Reg. 2022/858 Art. 18; ESMA Guidelines 1323, paras 11-12 |
| Is on-chain trading among eligible holders compatible with the Art. 25 bulletin board? | Peer-to-peer transfers between holders who found each other outside the platform look compatible. Any system where buy and sell interests can interact is not, unless the CSP also holds a MiFID trading-venue licence. Stellar's built-in order book is an open risk. | ECSPR Art. 25(2), recital 55; ESMA_QA_2501; MiFID II Art. 1(7), 4(1)(19); ESMA Opinion ESMA70-156-6360 |
| Cost and time to get licensed | EU deadline: completeness check within 25 working days, then a decision within 3 months. AFM: EUR 200 per hour of work, capped at EUR 75,000, plus an annual levy from EUR 697. AMF: no application fee stated, EUR 2,550 per year. FSMA: no CSP-specific fee published; a general EUR 2,500 authorisation fee may apply. | ECSPR Art. 12(4), (8); AFM; AMF; FSMA (see section 3) |
| Can dvdnd stay "software"? | Only if a licensed CSP runs the platform and dvdnd supplies the technology as an outsourced function, or each company offers only its own raise. Today's design (multi-company marketplace, investor onboarding, escrow, vault) matches the CSP definition. | ECSPR Art. 2(1)(a), Art. 9; ESMA_QA_810, ESMA_QA_804 |

---

## 1. Could dvdnd operate as a crowdfunding service provider?

### 1.1 What a "crowdfunding service" is, and where dvdnd fits

Art. 2(1)(a) ECSPR defines a crowdfunding service as "the matching of business funding interests of investors and project owners through the use of a crowdfunding platform", consisting of (i) "the facilitation of granting of loans" or (ii) "the placing without a firm commitment basis, as referred to in point (7) of Section A of Annex I to Directive 2014/65/EU, of transferable securities and admitted instruments for crowdfunding purposes issued by project owners or a special purpose vehicle, and the reception and transmission of client orders" for them.

A crowdfunding platform is "a publicly accessible internet-based information system operated or managed by a crowdfunding service provider" (Art. 2(1)(d)), and a provider is "a legal person who provides crowdfunding services" (Art. 2(1)(e)). Only authorised legal persons established in the Union may provide the service (Art. 3(1), Art. 12(1)).

Two ESMA Q&As narrow the definition:
- A company that only offers its own projects is not providing a crowdfunding service. ESMA's reason is that the element of "matching of business funding interests of investors and project owners" is missing (ESMA_QA_810, formerly Q&A 3.12).
- "The reception and transmission of client orders has to be provided jointly with the placement" (ESMA_QA_2052, formerly Q&A 4.3).

dvdnd describes itself as "designed as compliance software rather than a broker (a draft strategy, not legal advice)" and says it "takes a flat fee per raise and no transaction-based pay" (`README.md`). Its own design documents only use US concepts (Reg S, Reg D 506(c), Rule 144, the Exchange Act §12(g) holder cap) and never mention the ECSPR, MiFID II or MiCA (`ARCHITECTURE.md`).

Interpretation, element by element:

| ECSPR element | dvdnd today (`ARCHITECTURE.md`) | Fits? |
|---|---|---|
| Matching investors and several project owners | `registry` lists many verified companies; investors pick a raise on dvdnd's site | Yes. ESMA_QA_810 says this element is missing for single-issuer offers. Here it is present. |
| A platform "operated or managed" by the provider | dvdnd's web app, the platform key (company verifier, credential issuer) and a 2-of-3 council that can suspend companies and sets the listing fee | Yes |
| Placing without a firm commitment | Companies open fixed-price raises; dvdnd takes no underwriting risk | Yes, if the token is a transferable security (see 1.3) |
| Reception and transmission of orders | Investor `invest()` calls go through dvdnd's front-end into the `offering` contract | Likely, and ESMA_QA_2052 treats it together with placing |
| Due diligence on project owners (Art. 5) | DNS and GLEIF verification, KYB evidence hash in `registry` | dvdnd already does a version of this |

Interpretation: the flat listing fee does not change the analysis. The definition looks at the activity, not at how it is paid.

### 1.2 The EUR 5,000,000 ceiling

The ECSPR "does not apply to" "crowdfunding offers with a consideration of more than EUR 5 000 000, which are to be calculated over a period of 12 months" (Art. 1(2)(c)). The sum counts, for one project owner:
- (i) the total consideration of its crowdfunding offers of transferable securities and admitted instruments and the amounts raised through crowdfunding loans, and
- (ii) "the total consideration of offers to the public of transferable securities made by the project owner ... pursuant to the exemption under Article 1(3), or Article 3(2), of Regulation (EU) 2017/1129" (Art. 1(2)(c)(ii)).

Prospectus Regulation Art. 1(3) was deleted by Regulation (EU) 2024/2809, Art. 1, point (1)(a), so that part of the cross-reference no longer points to an exemption. Interpretation: offers exempt under Art. 3(2) still count toward the EUR 5M.

ESMA confirms the calculation. It adds up (a) the project owner's crowdfunding offers of securities and admitted instruments, (b) its crowdfunding loans and (c) its prospectus-exempt public offers. If that sum is above EUR 5,000,000, "the offer shall be considered as not covered by the ECSPR" (ESMA_QA_2437, 12/02/2025). The 12 months are the 12 months "preceding the date of launch" (ESMA_QA_2047, formerly Q&A 3.15), and the limit applies "irrespective of the fact that the crowdfunding offer is made on a single or several crowdfunding platforms" (ESMA_QA_2048, formerly Q&A 3.16).

Interpretation, for the EUR 1-8M raise size in issue #18: a company raising more than EUR 5M in 12 months cannot use the ECSPR for that raise, and earlier prospectus-exempt offers by the same company eat into the limit. Above the limit the raise falls back on the Prospectus Regulation and MiFID II (see 4.3 and #18).

The EUR 5M figure has not changed. EUR-Lex lists one amendment to the ECSPR, Delegated Regulation (EU) 2022/1988, and that one only extended the transitional period in Art. 48(1) "until 10 November 2023". The other acts listed there are delegated and implementing acts that complete the Regulation. The Commission's December 2025 proposal on the DLT Pilot Regime and other market rules (COM(2025) 943, procedure 2025/0383(COD)) does not mention Regulation 2020/1503. I did not find any other EU proposal that changes the figure.

### 1.3 Which instruments are admissible

The ECSPR covers three kinds of instrument:

1. Transferable securities, defined by reference to MiFID II (Art. 2(1)(m)). MiFID II Art. 4(1)(44): "those classes of securities which are negotiable on the capital market, with the exception of instruments of payment", including "(b) bonds or other forms of securitised debt".
2. Admitted instruments for crowdfunding purposes: "shares of a private limited liability company that are not subject to restrictions that would effectively prevent them from being transferred" (Art. 2(1)(n)).
3. Loans: "an agreement whereby an investor makes available to a project owner an agreed amount of money for an agreed period of time and whereby the project owner assumes an unconditional obligation to repay that amount to the investor, together with the accrued interest" (Art. 2(1)(b)).

Interpretation for dvdnd's profit right:
- Built as a profit-linked bond or securitised Genussschein (the forms #23 recommends): this can be a transferable security under point (44)(b), and so admissible through Art. 2(1)(m). Whether a specific national instrument qualifies is still a national-law question for counsel.
- Left as a bare contractual profit share (the current `app/src/lib/agreement.ts`): it is not a share, so not (n). It has no unconditional duty to repay principal with interest, so not a "loan" under (b). If it is also not negotiable as a class, it is not (m) either, and then it has no route into the ECSPR. Whether the token form makes it negotiable is the #18 question. Section 2.2 shows that a whitelist and a lock-up alone do not stop a token from being a transferable security.
- A hybrid (fixed principal repayment plus a profit-linked coupon) is not addressed by the loan definition. Counsel would have to decide whether it is a loan or a security.

ESMA's MiCA guidelines point the same way. Crypto-assets that give "equivalent rights to those granted by shares, bonds" are treated as transferable securities, and bond-like tokens are those that "provide to their holders regular interest payments and/or promise the repayment of the principal at a future date" (ESMA Guidelines ESMA75453128700-1323, Annex III, paras 13 and 26). The guidelines do not use the phrase "profit-sharing rights".

### 1.4 Investor protection rules that change the product

The first four rows apply to non-sophisticated investors. The KIIS applies to every offer. Together they would change how dvdnd's raise flow works:

| Rule | Text | Effect on dvdnd (Interpretation) |
|---|---|---|
| Entry knowledge test | The provider must assess "whether and which crowdfunding services offered are appropriate" (Art. 21(1)), reviewed every two years (Art. 21(3)) | A test step before `invest()`. Delegated Regulation (EU) 2022/2114 sets the content. |
| Loss simulation | Investors must "simulate their ability to bear loss, calculated as 10 % of their net worth" (Art. 21(5)) | A second onboarding step. |
| Large tickets | Above "the higher of either EUR 1 000 or 5 % of that investor's net worth", the investor gets a risk warning, gives explicit consent and proves understanding (Art. 21(7)) | Extra consent screen for larger investments. |
| Reflection period | The investor may revoke "without giving a reason"; the period starts at the offer to invest "and shall expire after four calendar days" (Art. 22(2)-(3)) | The `offering` contract only refunds when a raise fails. A revocation path for the first four days is needed. |
| KIIS | "drawn up by the project owner for each crowdfunding offer", in an official language of the authorising state or another accepted language, "a maximum of six sides of A4-sized paper format if printed" (Art. 23(2), (7)) | A KIIS per raise, next to the on-chain agreement hash. Delegated Regulation (EU) 2022/2119 sets the template. |

ESMA allows a CSP to accept subscriptions only from sophisticated investors, as long as the website stays open to the public and does not push investors to ask for sophisticated status (ESMA_QA_2053). Interpretation: that would remove the first four steps for dvdnd, but not the KIIS.

### 1.5 Operating rules that collide with the current design

| Rule | Text | Collision (Interpretation) |
|---|---|---|
| No stake in own offers | "Crowdfunding service providers shall not have any participation in any crowdfunding offer on their crowdfunding platforms" (Art. 8(1)). Shareholders "holding 20 %, or more", managers and employees cannot be project owners (Art. 8(2)) | dvdnd's own team could not raise on dvdnd. |
| Client money | Where a provider handles payment transactions for securities, "they shall deposit the funds with" a central bank or "a credit institution authorised in accordance with Directive 2013/36/EU" (Art. 10(2)). It may provide payment services only if it, or the third party, "is a payment service provider in accordance with Directive (EU) 2015/2366" (Art. 10(4)). ESMA: "all payment services of a CSP must be performed by a payment services provider" (ESMA_QA_803, formerly Q&A 3.5) | Investor USDC sits in the `offering` escrow contract. Under MiCA, e-money tokens "shall be deemed to be electronic money" (MiCA Art. 48(2)), and electronic money is "funds" under PSD2 Art. 4(25). So the escrow is a payment question, not just a smart-contract detail. Even a CSP that provides no payment services must make sure that project owners accept funding only through a payment service provider (Art. 10(5)). If dvdnd or the CSP controls the escrow contract or its keys, holding the USDC may also be custody of crypto-assets for clients (MiCA Art. 3(1)(16)(a) and (17)), which needs authorisation under MiCA Art. 59(1). |
| Custody | "An entity providing custody services shall hold an authorisation in accordance with Directive 2013/36/EU or 2014/65/EU" (Art. 10(3)); ESMA_QA_801 (formerly Q&A 3.3) | During lock-up, `claim_tokens` locks tokens "straight into the vault" and deauthorizes the wallet. Whether that is custody needs counsel. Leaving tokens in the investor's wallet with the lock done by authorization flags avoids the question in design terms. ESMA_QA_801 adds that, under recital 28, instruments that under national law are only registered with the project owner or its agent count as safekept by a qualified custodian. Whether an issuer-controlled Stellar asset can fall under that is a question for counsel. |
| Capital | Prudential safeguards of "at least the higher of" "EUR 25 000" and "one quarter of the fixed overheads of the preceding year" (Art. 11(1)) | A fixed cost of becoming a CSP. |
| SPVs | Through an SPV "only one illiquid or indivisible asset shall be offered" (Art. 3(6)) | Rules out a multi-company SPV run by the CSP. This matters for the Luxembourg compartment idea in #23. |

---

## 2. The token itself: tokenised form, transfer limits and on-chain trading

### 2.1 Tokenised form

The ECSPR text contains no reference to distributed ledgers, tokens or crypto-assets. Recital 15 only says initial coin offerings "differ considerably from crowdfunding services regulated under this Regulation".

MiFID II was changed by the DLT Pilot Regime (Regulation (EU) 2022/858, Art. 18) so that "'financial instrument' means those instruments specified in Section C of Annex I, including such instruments issued by means of distributed ledger technology". ESMA's guidelines add that "the technological format of crypto-assets should not be considered a determining factor", and "tokenised financial instruments should continue to be considered as financial instruments for all regulatory purposes" (Guidelines 1323, Annex III, paras 11-12).

MiCA "does not apply to crypto-assets that qualify as" "(a) financial instruments" (MiCA Art. 2(4)). Interpretation: a dvdnd token built as a transferable security is therefore regulated as a security, not under MiCA.

Interpretation: a profit-linked bond recorded on Stellar can be offered through a CSP. The ECSPR does not prohibit it. It does not explicitly allow it either, so the CSP's home regulator should be asked before filing.

### 2.2 AUTH_REQUIRED, lock-ups, holder caps and clawback

dvdnd's tokens can only move between wallets the `offering` contract has authorised, sit in a lock-up after the raise, have a holder cap, and can be frozen or clawed back by the raise's compliance account (`ARCHITECTURE.md`).

- The ECSPR's transfer-restriction test, "restrictions that would effectively prevent them from being transferred", is written for admitted instruments (shares) only (Art. 2(1)(n)).
- For transferable securities, ESMA's guidelines say "if inherent restrictions on transfer prevent a crypto-asset from being negotiated, it is not a transferable security". It adds: "The abstract possibility of being transferred or traded should be deemed sufficient", even with a temporary lock-up (Annex III, paras 28-29). In footnotes, ESMA says that "the fact that investors must be for instance whitelisted should not on its own prevent a crypto-asset" from being a transferable security, and that time-lock transfers and geographical restrictions "should be assessed on a case-by-case basis" (Annex III, footnotes 41-42).
- Belgium, the Netherlands and France have all told ESMA they comply with these guidelines (ESMA compliance table ESMA75-113276571-1626, 17 July 2026).

Interpretation: the lock-up and the whitelist alone do not stop the token from being a transferable security, and so do not block the ECSPR route. No text addresses the holder cap or issuer clawback. Those need a case-by-case view from counsel.

### 2.3 Can holders trade among themselves on-chain?

A CSP "may operate a bulletin board on which they allow their clients to advertise interest in buying and selling" securities originally offered on the platform (Art. 25(1)). But the bulletin board "shall not be used to bring together buying and selling interests by means of the crowdfunding service provider's protocols or internal operating procedures in a way that results in a contract", and "shall therefore not consist of an internal matching system that executes client orders on a multilateral basis" (Art. 25(2)).

ESMA repeats that "the bulletin board cannot be used to bring together buying and selling interests". Only a CSP that is also a MiFID investment firm or market operator "may decide to operate a trading venue" for transferable securities (ESMA_QA_2501, 03/04/2025). Recital 55 adds that, "where so permitted by national law", a provider can "transfer the ownership of shares" by updating its information system, and that a provider without a separate MiFID authorisation should tell investors that "any buying and selling activity on their crowdfunding platform is at the investor's discretion and responsibility".

MiFID II defines a multilateral system as one "in which multiple third-party buying and selling trading interests in financial instruments are able to interact in the system" (Art. 4(1)(19)), and an MTF as one that "brings together multiple third-party buying and selling interests in financial instruments ... in a way that results in a contract" (Art. 4(1)(22)).

Interpretation:
- A bilateral transfer that the dvdnd contracts only check for eligibility, after the buyer and seller found each other outside the platform, does not bring together buying and selling interests in the system. That looks compatible with Art. 25.
- Any order book, offer matching or automatic execution run by dvdnd does fit the Art. 25(2) prohibition and the MTF wording.
- Open risk: the Stellar DEX. dvdnd's tokens are classic Stellar assets (`ARCHITECTURE.md`), and the README already plans for this: "After the lock-up, holders trade on Stellar's order book." (`README.md`). Stellar's documentation says a fully authorized account can "make and receive payments, place orders, and deposit into a liquidity pool" (developers.stellar.org, "Asset Design Considerations", section "Controlling access to an asset with flags"). Matching on that order book happens at protocol level. The texts do not say who, if anyone, "operates" that system. The same page describes no issuer setting that allows payments but blocks DEX offers. This should go to counsel before the planned order-book trading after lock-up goes live.

The test is wider than the MTF wording above. MiFID II Art. 1(7) says "All multilateral systems in financial instruments shall operate either in accordance with the provisions of Title II concerning MTFs or OTFs or the provisions of Title III concerning regulated markets." ESMA's Opinion on the trading venue perimeter (ESMA70-156-6360, 2 February 2023) adds that the definition of a multilateral system "does not require the conclusion of a contract". It also says a bulletin board stays outside that definition only if it just aggregates and broadcasts interests, does not let users communicate or negotiate (match alerts included) and offers no way to execute (Annex, paras 22 and 29). Interpretation: a peer-to-peer transfer is only safe if buyer and seller found each other outside dvdnd's system.

A bulletin board also comes with duties of its own. The CSP has to explain its nature, make sellers provide the KIIS, give non-sophisticated buyers the Art. 19(2) information and the Art. 21(4) risk warning, and mark any suggested reference price as non-binding (Art. 25(3) and (5)).

Interpretation: Stellar's SEP-8 ("Regulated Assets") is a possible technical answer to the DEX question. It requires the issuer to set Authorization Required and Authorization Revocable, and an approval server run by the issuer decides on each transaction. That could allow transfers and refuse order-book offers. It would replace the current standing authorisation.

### 2.4 The DLT Pilot Regime as a secondary-market route

The DLT Pilot Regime (Regulation (EU) 2022/858) allows a "DLT multilateral trading facility" that only admits DLT financial instruments to trading (Art. 2(6)). Today it is capped:
- shares of issuers with a market capitalisation "of less than EUR 500 million" (Art. 3(1)(a));
- bonds "with an issue size of less than EUR 1 billion" (Art. 3(1)(b));
- a total market value that "shall not exceed EUR 6 billion" (Art. 3(2)).

Only "a legal person who is authorised as an investment firm, or authorised to operate a regulated market" can apply to run a DLT MTF (Art. 8(1)).

The Commission proposed in December 2025 to raise the regime's threshold and remove the product-specific limits (COM(2025) 943, procedure 2025/0383(COD)). On 5 October 2026 the Presidency put a compromise text to the Council with a view to a general approach (Council document 13777/26). This is a step in an ongoing procedure, not adopted law.

Interpretation: a DLT MTF would solve the secondary-trading question, but it needs an investment firm or market operator to run it. That is a different and much heavier licence than a CSP, and not something dvdnd could hold as a software company. Because MiFID II now counts instruments issued by means of DLT as financial instruments, an existing MTF operator could also be a route.

---

## 3. Authorisation in Belgium, the Netherlands and France

### 3.1 The EU procedure, which is the same everywhere

- Application contents: Art. 12(2) lists items (a) to (r), from articles of association and a programme of operations to prudential safeguards, outsourcing arrangements and KIIS verification procedures. Delegated Regulation (EU) 2022/2112 sets the format.
- Completeness check: "within 25 working days of receipt of the application" (Art. 12(4)).
- Decision: "within three months from the date of receipt of a complete application" (Art. 12(8)).
- Passport: the home authority passes a cross-border notification to the host states within 10 working days, and services may start "at the latest 15 calendar days after submitting the information" (Art. 18(2), (4)). Member States may not require a physical presence (Art. 12(12)).
- Market size: ESMA's register shows 229 providers "had 'authorised' status by the end of 2024" (ESMA Market Report "Crowdfunding in the EU 2025", ESMA50-481369926-30854, 22 December 2025, footnote 2).

### 3.2 Country comparison

| | Belgium (FSMA) | Netherlands (AFM) | France (AMF) |
|---|---|---|---|
| National law | The FSMA names the "Law of 23 February 2022 Implementing certain aspects of Regulation (EU) 2020/1503" (FSMA news, 04/04/2022). The designation itself is in bill DOC 55 2400/003 (text adopted in committee on 2 February 2022), Art. 13, which inserts an Art. 6 into the law of 18 December 2016: "De FSMA staat in voor de taken als bevoegde autoriteit waarvan sprake in de Verordening 2020/1503" ["The FSMA performs the tasks of competent authority under Regulation 2020/1503"]. The final text in the Belgian Official Gazette was not checked. | Besluit van 14 oktober 2021, Stb. 2021, 497: AFM for the whole Regulation "met uitzondering van artikel 11" ["except Article 11"], De Nederlandsche Bank for Art. 11; in force "met ingang van 10 november 2021", with some exceptions. The application fee was set in Stcrt. 2021, 48097. | Ordonnance n° 2021-1735 of 22 December 2021 "modernisant le cadre relatif au financement participatif" (JORF 23 December 2021) adapted French law to the ECSPR. The AMF grants the authorisation; for lending, "the authorisation can only be issued once the ACPR has given its assent" (AMF guide "Operating as a crowdfunding service provider in France"). |
| How to apply | The FSMA provides forms "to facilitate the preparation of an application for authorization" (FSMA news, 04/04/2022). No published procedure page or processing time beyond the EU deadlines was found. | The AFM changed its process on 1 December 2026: applications now run through the AFM Portaal in ten steps. For a CSP licence the applicant "stuurt u een mail naar CSPvergunningaanvraag@afm.nl" ["you send an e-mail to CSPvergunningaanvraag@afm.nl"] and gets instructions back. After filing, the AFM reports the result of a completeness "quickscan" "Binnen twee weken" ["within two weeks"] and then holds a kick-off meeting. | The guide recommends contacting psfp@amf-france.org before filing, to present the project; the file itself goes in on the ROSA extranet; authorisation "may be granted within three months of the submission of a full application file". |
| Application fee | No CSP-specific fee found. The Royal Decree of 17 May 2012 on FSMA operating costs sets a general fee of EUR 2,500 for undertakings that apply for an authorisation, "unless otherwise provided for" (Art. 28 §1, FSMA consolidation updated to 2019). Whether it applies to CSPs has to be asked. | The AFM page says the application is charged "op basis van de bestede uren" ["based on the hours spent"]. The rate is "€ 200 per uur dat de AFM werkzaamheden verricht met een maximum van € 75.000" ["EUR 200 per hour of AFM work, up to EUR 75,000"] (item EU.A1.07, Regeling bekostiging financieel toezicht eenmalige handelingen, version in force since 22 September 2026). | None stated in the AMF guide |
| Annual cost | No CSP-specific levy found in the FSMA documents that could be opened. | 2026: EUR 697 plus EUR 2.81 per EUR 1,000 of turnover up to EUR 2.5M, lower rates above (Regeling bekostiging financieel toezicht 2026, Stcrt. 2026, 20792) | "Le montant de la contribution est fixé à 2 550 €" ["The contribution is EUR 2,550"] (AMF guide on fees, January 2025; CMF Art. L. 621-5-3, II, 4° l), amount set by CMF Art. D. 621-29, 12°). Not separately confirmed for 2026. |
| KIIS language | "The key investment information sheet must be drawn up in at least one of the official languages or in English." | No national rule found, so only ECSPR Art. 23 applies. | For providers passported into France, "the key investment information sheet and all promotional communications disseminated in France must be in French". |
| Licensed CSPs | 10 (FSMA list, last verified 15/12/2026) | Not counted for this note (see the AFM register). | 59 at 31 December 2024 (AMF, 19/12/2025) |

Interpretation:
- Belgium expressly accepts an English KIIS, and the FSMA list shows a small field of 10 providers. Only a general EUR 2,500 application fee is published; the CSP fee and levy have to be asked.
- The Netherlands publishes the most on cost and process. The new portal process from 1 December 2026 is described step by step.
- France had the most active providers in ESMA's 2025 market report ("France had the highest number of providers (50)", page 8) and has the clearest guide. A provider passporting into France must still produce French KIIS and marketing.
- For dvdnd's target markets (Germany, France, Czechia, Portugal, from #23), any of the three home states works through the Art. 18 passport. The language rule of each host state still applies (Art. 23(3), Art. 27(3)).

---

## 4. Becoming a CSP, or staying a software provider

### 4.1 The three options

Option A: dvdnd gets its own CSP licence. dvdnd keeps the marketplace and becomes the regulated party. This brings all of section 1.4 and 1.5: entry test, loss simulation, four-day reflection period, KIIS per raise, client money through a credit institution or PSP, the EUR 25,000 minimum safeguards, and the conflicts rules.

Option B: a licensed CSP runs the platform and dvdnd supplies the software. The ECSPR allows a provider to rely "on a third party for the performance of operational functions" (Art. 9(1)), but the provider "shall remain fully responsible for compliance with this Regulation with respect to the outsourced activities" (Art. 9(3)). ESMA states that "the ECSPR does not provide a regulatory framework for tied agents" (ESMA_QA_804, formerly Q&A 3.6, 19/05/2022). I found no ESMA Q&A on white-label or pure technology providers. A Q&A on nominee services says that where they include custody, Art. 10(3) applies, so the custodian needs an authorisation under Directive 2013/36/EU or 2014/65/EU (ESMA_QA_2601, 04/07/2025).

Option C: each company offers only its own raise. ESMA says this is not a crowdfunding service (ESMA_QA_810), so the ECSPR does not apply. Other EU and national rules still do, starting with the Prospectus Regulation (#18) and, if the token is a security, MiFID II for anyone placing it or transmitting orders.

Options A and B have one more advantage. An offer made through an authorised CSP is exempt from the prospectus obligation, "provided that it does not exceed the threshold laid down in point (c) of Article 1(2)" of the ECSPR (Prospectus Regulation Art. 1(4)(k), inserted by ECSPR Art. 46). Interpretation: Option C and raises above EUR 5M do not get this exemption.

They do not need it below EUR 12M. Since 5 June 2026 (Regulation (EU) 2024/2809, Art. 4(3)), an offer is exempt from the prospectus obligation if "such offers are not subject to notification in accordance with Article 25" and "the total aggregated consideration in the Union for the securities offered is less than EUR 12 000 000 per issuer or offeror calculated over a period of 12 months" (Prospectus Regulation Art. 3(2)). A Member State may opt for EUR 5,000,000 instead (Art. 3(2a)). For offers exempt under either threshold, "a Member State may require the issuer to file and make available to the public" a short information document (Art. 3(2d)). Germany (WIB), the Netherlands (informatiedocument) and France (DIS) do. The #18 note (`research_notes/share-token-eu-classification.md`, PR #65) has the details per country.

Interpretation: this makes Option C workable up to EUR 12M per company over 12 months without a prospectus, as long as the offer is not passported, the Member State has not opted for EUR 5M, and the national document is filed where one is required. MiFID II still applies to anyone placing the token or transmitting orders (section 4.3).

### 4.2 What "staying software" would mean in practice

This is an interpretation, based on Art. 2(1)(a), Art. 9 and Art. 10 ECSPR and ESMA_QA_801, ESMA_QA_803 and ESMA_QA_810.

1. The marketplace. The multi-company listing and the investor journey would have to run under a licensed CSP's name (Option B), or each issuer would run its own offer on its own site, with dvdnd only licensing software and not presenting several issuers to investors (Option C, ESMA_QA_810).
2. Order flow. dvdnd's front-end would no longer receive and pass on investors' subscriptions in its own name.
3. The USDC escrow. It would have to run under a PSP or credit institution, not under contracts dvdnd administers.
4. The vault during lock-up. It would move to an authorised custodian, or be replaced by a lock done through authorization flags in the investor's own wallet.
5. The platform key and the council. Company verification, credential issuing, suspending companies and setting the listing fee are platform-operator functions. Under Option B they belong to the CSP, with dvdnd operating them as an outsourced function.
6. The fee. A software licence fee paid by the CSP fits Option B better than a listing fee charged by dvdnd to issuers.

### 4.3 Raises above EUR 5M

Above the ECSPR ceiling there is no crowdfunding licence to use. "Reception and transmission of orders" and "placing of financial instruments without a firm commitment basis" are MiFID II investment services (Annex I, Section A, points (1) and (7)), which need authorisation as an investment firm (MiFID II Art. 5(1)). The optional national exemption in MiFID II Art. 3(1) does not help: it covers only persons that "are not allowed to provide any investment service except the reception and transmission of orders" and/or advice. Interpretation: that excludes placing. Authorised CSPs are themselves outside MiFID II (Directive (EU) 2020/1504, which inserts Art. 2(1)(p) into MiFID II). Interpretation: that exclusion does not cover a raise the ECSPR itself does not apply to, so placing it would still need a MiFID authorisation. Counsel should confirm this.

The prospectus is a separate question. Art. 1(4)(k) does not cover a raise above EUR 5M, but Art. 3(2) of the Prospectus Regulation exempts offers that are not passported and stay below EUR 12M in the Union per issuer or offeror over 12 months, unless the Member State has opted for EUR 5M (Art. 3(2a); see 4.1 and #18). Interpretation: a raise of EUR 5-12M can go ahead without a prospectus, with the national information document where one applies. The MiFID question above stays.

---

## What this means for dvdnd

1. Fix the instrument first. The ECSPR route needs a transferable security or an admitted instrument. A contract right recorded only in `agreement.ts` is not clearly either. Once it is a freely transferable token it may already count as a transferable security under MiFID II Art. 4(1)(44), and that is the #18 question; the label does not decide it. Building it as a profit-linked bond or a securitised Genussschein (#23) makes the ECSPR route clear.
2. Cap ECSPR raises at EUR 5M per company per 12 months, counting earlier prospectus-exempt offers. A raise above that, or any raise under Option C, needs no prospectus below EUR 12M per company over 12 months if it is not passported (Prospectus Regulation Art. 3(2)), unless the Member State has opted for EUR 5M (Art. 3(2a)). Budget for the national document where one applies (German WIB, Dutch informatiedocument, French DIS; see the #18 note). Placing the token or transmitting orders still needs a MiFID investment firm (section 4.3), which is outside a software company's reach.
3. Prefer Option B for the first launch: partner with an authorised CSP. The CSP is the regulated party and may outsource operational functions to dvdnd under Art. 9, but it stays fully responsible, and the ECSPR has no tied-agent regime (ESMA_QA_804). So the platform must run in the CSP's name, with dvdnd as its technology supplier. ESMA's trading venue Opinion takes a similar line for trading systems: where an investment firm sets the rules and "merely uses a software provider", the firm is the operator and the software provider is not in scope (Annex, para 17). Ask candidate CSPs early whether their home regulator accepts tokenised securities on Stellar, because the ECSPR is silent on it.
4. If dvdnd later wants its own licence, Belgium, the Netherlands and France all give the same passport, so the choice comes down to cost, speed and language. The Netherlands publishes the clearest costs and process. Belgium accepts an English KIIS for Belgian investors but has not published its CSP fees, so ask the FSMA and the AFM for fees and timelines before choosing. The host-state language rules (Art. 23(3), Art. 27(3)) apply in Germany, France, Czechia and Portugal whichever home state is chosen. Budget for the EUR 25,000 minimum safeguards.
5. Change the contracts before any EU raise:
   - add a four-day revocation path to `offering` for non-sophisticated investors;
   - add an entry-test and loss-simulation step before `invest()`;
   - attach a KIIS to each raise;
   - route escrow through a PSP or credit institution;
   - reconsider holding locked tokens in `vault`.
6. Hold the planned order-book trading until counsel has looked at the Stellar DEX. The README plans for holders to trade on Stellar's order book after lock-up, and authorised holders can place orders there. Until that question is answered, allow only peer-to-peer transfers between holders who found each other outside the platform, which is the pattern Art. 25 and ESMA_QA_2501 describe. SEP-8 per-transaction approval is worth testing as the technical way to enforce that.

## Questions for counsel

1. Does each of the instruments recommended in #23 (German eWpG Genussschein, French obligation on a DEEP register, Czech dluhopis, Portuguese obrigação) qualify as a "transferable security" under MiFID II Art. 4(1)(44) for ECSPR purposes, given dvdnd's holder cap and issuer clawback?
2. Would the FSMA, AFM or AMF accept a CSP offering transferable securities that are issued and recorded on a public blockchain (Stellar), and what would they require from the register or transfer agent?
3. Does dvdnd's escrow contract, which holds investor USDC until a raise succeeds or fails, count as a payment service or as holding client funds under ECSPR Art. 10 and PSD2, even though there is no admin withdrawal path? Is controlling that contract custody of crypto-assets under MiCA Art. 3(1)(16)(a) and (17)?
4. Does locking tokens in the `vault` contract during lock-up count as custody under ECSPR Art. 10(3), or can recital 28 (ESMA_QA_801) cover tokens registered on the issuer's own Stellar asset?
5. If authorised holders can trade the token on the Stellar DEX, is that a "multilateral system" under MiFID II Art. 1(7) and Art. 4(1)(19), and would the CSP, the issuer or nobody be treated as operating it?
6. In Option B, can dvdnd keep running the platform key and the eligibility gate as an outsourced operational function under Art. 9, or must the CSP hold those keys itself?
7. Does dvdnd's residence-based eligibility gate (which excludes US persons and sanctioned countries) fit ESMA's statement that access to the website of a crowdfunding platform "cannot be reserved or restricted to a preselected group of investors" (ESMA_QA_2053, formerly Q&A 5.19)?
8. Does the general EUR 2,500 application fee in Art. 28 §1 of the Royal Decree of 17 May 2012 apply to CSPs, what is the FSMA's annual levy for a CSP, and how long does an FSMA authorisation take in practice?

---

## Sources

EU legislation (EUR-Lex)
- Regulation (EU) 2020/1503 (ECSPR): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32020R1503 ; amendment history: https://eur-lex.europa.eu/legal-content/EN/ALL/?uri=CELEX:32020R1503
- Delegated Regulation (EU) 2022/1988 (transitional period extension): https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32022R1988
- Delegated Regulation (EU) 2022/2112 (authorisation application): https://eur-lex.europa.eu/eli/reg_del/2022/2112/oj/eng
- Delegated Regulation (EU) 2022/2114 (entry knowledge test and loss simulation): https://eur-lex.europa.eu/eli/reg_del/2022/2114/oj/eng
- Delegated Regulation (EU) 2022/2119 (KIIS): https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32022R2119
- Regulation (EU) 2017/1129 (Prospectus Regulation), consolidated text of 5 June 2026: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02017R1129-20260605
- Regulation (EU) 2024/2809 (Listing Act): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R2809
- Directive 2014/65/EU (MiFID II): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32014L0065
- Directive (EU) 2020/1504 (CSPs excluded from MiFID II): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32020L1504
- Regulation (EU) 2023/1114 (MiCA): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32023R1114
- Regulation (EU) 2022/858 (DLT Pilot Regime): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32022R0858
- Directive (EU) 2015/2366 (PSD2): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32015L2366
- COM(2025) 943 (proposal amending the DLT Pilot Regime, among others): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:52025PC0943
- Council document 13777/26 (Presidency note preparing the general approach, 5 October 2026): https://data.consilium.europa.eu/doc/document/ST-13777-2026-INIT/en/pdf

ESMA
- Q&A on the ECSPR, ESMA35-42-1088 (frozen at 31 December 2023): https://www.esma.europa.eu/sites/default/files/library/esma35-42-1088_qas_crowdfunding_ecspr.pdf
- Q&A tool entries, each at https://www.esma.europa.eu/publications-data/questions-answers/<ID> : 801, 803, 804, 810, 2047, 2048, 2052, 2053, 2437, 2501, 2601
- Guidelines on the qualification of crypto-assets as financial instruments, ESMA75453128700-1323 (Final Report, 17 December 2024): https://www.esma.europa.eu/sites/default/files/2024-12/ESMA75453128700-1323_Final_Report_Guidelines_on_the_conditions_and_criteria_for_the_qualification_of_CAs_as_FIs.pdf
- Compliance table, ESMA75-113276571-1626: https://www.esma.europa.eu/sites/default/files/2025-10/ESMA75-113276571-1626_Compliance_table_Guidelines_on_qualification_of_crypto-assets_as_financial_instruments.pdf
- Opinion on the trading venue perimeter, ESMA70-156-6360 (2 February 2023): https://www.esma.europa.eu/sites/default/files/library/ESMA70-156-6383%20Final%20Report%20on%20ESMA%27s%20Opinion%20on%20the%20trading%20venue%20perimeter.pdf
- Market report "Crowdfunding in the EU 2025", ESMA50-481369926-30854: https://www.esma.europa.eu/sites/default/files/2025-12/ESMA50-481369926-30854_ESMA_Market_Report_Crowdfunding_in_the_EU_2025.pdf

Belgium (FSMA)
- News on the new legislation (04/04/2022): https://www.fsma.be/en/news/new-legislation-governing-crowdfunding-service-providers
- Marketing and language requirements: https://www.fsma.be/en/marketing-requirements
- List of licensed CSPs: https://www.fsma.be/en/list/crowdfunding-service-providers-licensed-belgium-under-regulation-eu-20201503
- Bill DOC 55 2400/003: https://www.lachambre.be/FLWB/PDF/55/2400/55K2400003.pdf
- Royal Decree of 17 May 2012 on FSMA operating costs (English consolidation): https://www.fsma.be/sites/default/files/media/files/2021-07/rd_17-05-2012_eng.pdf

Netherlands (AFM)
- Applying for a licence: https://www.afm.nl/nl-nl/sector/crowdfundingplatformen/vereisten-en-vergunning/vergunning-aanvragen
- Stb. 2021, 497: https://zoek.officielebekendmakingen.nl/stb-2021-497.html
- Stcrt. 2021, 48097 (application fee): https://zoek.officielebekendmakingen.nl/stcrt-2021-48097.html
- Regeling bekostiging financieel toezicht eenmalige handelingen, consolidated: https://wetten.overheid.nl/BWBR0041647/
- Regeling bekostiging financieel toezicht 2026, Stcrt. 2026, 20792: https://zoek.officielebekendmakingen.nl/stcrt-2026-20792.html
- Register of crowdfunding platforms: https://www.afm.nl/~/media/Files/registers/register-crowdfunding-platformen.ashx

France (AMF)
- Operating as a crowdfunding service provider in France: https://www.amf-france.org/sites/institutionnel/files/pdf/61050/en/Operating_as_a_crowdfunding_service_provider_in_France.pdf
- Fees guide (January 2025): https://www.amf-france.org/sites/institutionnel/files/private/2025-11/2025-guide-des-contributions-vf1_0.pdf
- Key figures 2024 (19/12/2025): https://www.amf-france.org/fr/actualites-publications/actualites/prestataires-de-services-de-financement-participatif-chiffres-cles-2024

dvdnd repository
- README: https://github.com/forever8896/dvdnd/blob/main/README.md
- ARCHITECTURE: https://github.com/forever8896/dvdnd/blob/main/ARCHITECTURE.md
- Issue #18 (raise size of EUR 1-8M): https://github.com/forever8896/dvdnd/issues/18
- research_notes/profit-right-legal-form.md (#23)
- research_notes/share-token-eu-classification.md (#18, PR #65)

Stellar
- Asset Design Considerations (Controlling access to an asset with flags): https://developers.stellar.org/docs/tokens/control-asset-access
- SEP-8 Regulated Assets: https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0008.md
