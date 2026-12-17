# Are dvdnd Share Tokens EU Financial Instruments?

- Date: 2026-12-17
- Jurisdiction scope: EU law (MiFID II, MiCA, the Prospectus Regulation as amended by the Listing Act, the DLT Pilot Regime), plus the national prospectus thresholds of France, the Czech Republic, Portugal, Germany and the Netherlands.
- Repository scope boundary: `research_notes/profit-right-legal-form.md` (#23) covers which national legal form the profit right should take, and `research_notes/ecspr-crowdfunding-licence.md` (#19) covers the EU crowdfunding licence. This note does not repeat either. It takes the token as `ARCHITECTURE.md`, `README.md` and `app/src/lib/agreement.ts` describe it today and asks how EU law classifies it. Broker/ATS risk is #21, transfer-agent rules #22, GDPR/AML #24, tax #25.
- Method: EU law was read on EUR-Lex, using the consolidated Prospectus Regulation in force since 5 June 2026 (CELEX 02017R1129-20260605). Quotes from web pages (EUR-Lex, national legislation sites, regulator pages, GitHub) were checked character by character against the live page on 17 December 2026. Quotes from PDFs were checked by exact phrase search in the PDF text. Where a statement is my reading of a text and not what the text says, it is marked Interpretation. If I could not confirm something in an official source, the note says so.

> **Disclaimer:** This is research to frame decisions, not legal advice. Final positions will be reviewed by qualified counsel.

---

## Short answer

| Question | Answer | Main source |
|---|---|---|
| 1. Is the token a transferable security? | If the right is issued in a form that moves with the token (the #23 forms), very likely yes. The MiFID II list is open ("such as"), ESMA looks at substance over form, and a whitelist or lock-up alone does not stop a token from qualifying. For the token as built today, where the right is a bare contract claim the token may not legally carry, it is uncertain: it may fail the negotiability test, and then MiCA applies instead. | MiFID II Art. 4(1)(44); ESMA Guidelines ESMA75453128700-1323, Annex III |
| 2. Does MiCA apply? | Not if the token is a financial instrument. If counsel concludes it is not one, it is a crypto-asset under MiCA, and an offer to the public needs a white paper unless a MiCA Art. 4(2) exemption applies. There is no route where neither regime applies to the token. | MiCA Art. 2(4)(a), Art. 3(1)(5), Art. 4(1)-(2) |
| 3. Prospectus exemptions for EUR 1-8M | Since 5 June 2026 the old EUR 1-8M national thresholds are gone. The EU default is EUR 12M per issuer or offeror over 12 months, and a Member State may opt for EUR 5M. All five countries in scope use EUR 12M today, so a EUR 1-8M raise needs no prospectus, but Germany, the Netherlands and France require a short national document. A pending Czech bill would move to EUR 5M. The 150-persons exemption still exists, and the EU Growth prospectus became the EU Growth issuance prospectus. | Prospectus Regulation Art. 1(4)(b), 3(2)-(2d), 15a; Reg. (EU) 2024/2809 Art. 4 |
| 4. Is the DLT Pilot Regime relevant? | Only through a licensed operator, and today probably not for this instrument. Its main use is settlement: securities traded on a trading venue must otherwise be recorded in a CSD. Art. 3(1) admits only shares, simple bonds and certain fund units, and a perpetual profit share fits neither of the first two cleanly. The Commission has proposed deleting that list; that is not law yet. | DLT Pilot Regime Art. 3(1), 5(2), 6(1), 8(1); CSDR Art. 3(2); COM(2025) 943 |

---

## 1. Is the token a transferable security under MiFID II?

### 1.1 The test

MiFID II Annex I, Section C lists financial instruments, starting with "(1) Transferable securities". Art. 4(1)(44) defines them as "those classes of securities which are negotiable on the capital market, with the exception of instruments of payment, such as:"

- "(a) shares in companies and other securities equivalent to shares in companies, partnerships or other entities, and depositary receipts in respect of shares;"
- "(b) bonds or other forms of securitised debt, including depositary receipts in respect of such securities;"
- "(c) any other securities giving the right to acquire or sell any such transferable securities or giving rise to a cash settlement determined by reference to transferable securities, currencies, interest rates or yields, commodities or other indices or measures;"

Interpretation: the words "such as" make the list illustrative. An instrument does not have to be a share or a bond to be a transferable security. It has to be a class, negotiable on the capital market, and not an instrument of payment.

ESMA's guidelines on the qualification of crypto-assets as financial instruments (ESMA75453128700-1323, Annex III) apply this test to tokens:
- "A substance over form approach should be adopted to determine if a crypto-asset qualifies as a financial instrument" (para 14).
- A crypto-asset is a transferable security if it "cumulatively fulfils the following three criteria" (para 15).
- Tokens form a class when they are interchangeable, "giving access to the same rights" (para 18).
- On negotiability, "if inherent restrictions on transfer prevent a crypto-asset from being negotiated, it is not a transferable security", but "The abstract possibility of being transferred or traded should be deemed sufficient", "even if there is a temporary lock-up period" (paras 28-29).
- "the fact that investors must be for instance whitelisted should not on its own prevent a crypto-asset" from being a transferable security, and time-lock transfers and geographical restrictions "should be assessed on a case-by-case basis" (footnotes 41-42, attached to paras 29 and 30).

### 1.2 Applying it to the dvdnd token

What the token carries today, from `app/src/lib/agreement.ts`: the company commits a set percentage "of its audited yearly net profit to holders of its dvdnd token", paid in USDC "to tokens locked for the full period, pro-rata", and "The commitment lasts for as long as the business operates." There is no principal to repay, no interest and no vote.

What the token does, from `ARCHITECTURE.md` and `README.md`: each company has one classic Stellar asset with `AUTH_REQUIRED`, `AUTH_REVOCABLE` and `AUTH_CLAWBACK_ENABLED`. During lock-up, `claim_tokens` locks the tokens "straight into the vault" and deauthorizes the wallet. After that, `authorize_holder` "admits new holders after lock-up, if eligible for the exemption and under the cap", and the README says "After the lock-up, holders trade on Stellar's order book."

Interpretation, criterion by criterion:

| Criterion | dvdnd token | Result |
|---|---|---|
| Class | All tokens of one company give the same profit share, pro rata | Met |
| Negotiable | Transferable among authorised holders after a temporary lock-up, with order-book trading planned | Met if moving the token legally transfers the right, on ESMA's reading (paras 28-29 and footnotes 41-42). Uncertain for today's bare contract claim (see 1.3). The holder cap and the issuer's clawback are not addressed by ESMA and need a case-by-case view. |
| Not an instrument of payment | It pays out USDC but is not used to pay for anything | Met |

Which illustrative category it falls in matters less than the result. It is not bond-like in ESMA's sense, because it does not "provide to their holders regular interest payments and/or promise the repayment of the principal at a future date" (para 26). It is closer to the share side: ESMA names "rights of dividend" as an example of rights that can "confer to their holders rights equivalent to the rights conferred by shares" (para 21). ESMA also notes that "share" "is not defined by the EU law" and that "Member States interpret this concept differently" (footnote 38). So whether a profit share without a vote counts as "equivalent to shares" can differ by country. Interpretation: that does not change the outcome, because a negotiable class of securities is a transferable security either way.

### 1.3 Does the answer depend on the legal form of the right?

Yes, but less than the label suggests.

- ESMA's substance-over-form rule (para 14) means calling the right a "contract" or a "Genussrecht" does not by itself keep a freely traded token outside MiFID II.
- The legal form still decides two inputs to the test. First, whether national law allows the right to be transferred by moving the token at all: #23 shows that for bare contract claims this is often not the case (in Germany a debtor who pays the old creditor is discharged unless it knows of the assignment, § 407 BGB; in France an assignment of a claim needs writing, Art. 1322 Code civil). Second, whether national law already places the instrument in a different regime: #23 notes that unsecuritised German Genussrechte are Vermögensanlagen under the VermAnlG.
- Interpretation: there are two consistent outcomes. Built as a securitised instrument (an eWpG Genussschein, a French obligation on a DEEP, a Czech dluhopis, a Portuguese obrigação, as #23 recommends), the token is very likely a transferable security. Left as a bare contract whose transfer does not legally move the right, it may fail the negotiability test, and then section 2 applies. The current design sits uncomfortably between the two: the token trades like a security while the right behind it is a contract.

## 2. Does MiCA apply?

MiCA "does not apply to crypto-assets that qualify as" "(a) financial instruments" (MiCA Art. 2(4)). ESMA's guidelines were issued under MiCA Art. 2(5) to decide exactly this question.

So if section 1 holds, MiCA does not apply and the token is regulated as a security.

The other direction matters too. MiCA defines a crypto-asset as "a digital representation of a value or of a right that is able to be transferred and stored electronically using distributed ledger technology or similar technology" (Art. 3(1)(5)). A Stellar profit-share token that is not a financial instrument fits that definition. Then "A person shall not make an offer to the public of a crypto-asset other than an asset-referenced token or e-money token in the Union unless that person" is a legal person and has drawn up, notified and published a crypto-asset white paper (Art. 4(1)). The white-paper duties fall away for an offer "to fewer than 150 natural or legal persons per Member State where such persons are acting on their own account", for an offer that does not exceed EUR 1 000 000 in the Union over 12 months, or for qualified investors only (Art. 4(2)). The offeror must still be a legal person.

Interpretation: dvdnd cannot avoid both regimes. Either the token is a security, or it is a MiCA crypto-asset. In the MiCA branch, dvdnd's own role in placing and trading would raise the crypto-asset service provider question (MiCA Art. 59), just as the MiFID branch raises the investment-firm question (#19, #21).

## 3. Prospectus Regulation: which exemptions fit a raise of EUR 1-8M?

### 3.1 What changed

The issue asks about Art. 1(3) and the national Art. 3(2) thresholds. Both were changed by the Listing Act, Regulation (EU) 2024/2809:

- Art. 1(3) (the EUR 1M floor) was deleted by Reg. 2024/2809, Art. 1, point (1)(a). That point is not in the later application dates of Art. 4(2) and (3), so on my reading it applied from the Regulation's entry into force in December 2024.
- Art. 3(1) and (2) were replaced, adding new paragraphs 2a to 2d (Art. 1, point (3)), which applies "from 5 June 2026" (Art. 4(3)). The old system of national thresholds between EUR 1M and EUR 8M is gone. Recital 8 explains the intent: below EUR 12M or EUR 5M, offers "should be exempted from the obligation to publish a prospectus, provided that those offers do not require passporting."

The rules in force today (consolidated text of 5 June 2026):

- Default EU threshold. Offers are exempt from the prospectus obligation if "such offers are not subject to notification in accordance with Article 25" and "the total aggregated consideration in the Union for the securities offered is less than EUR 12 000 000 per issuer or offeror calculated over a period of 12 months" (Art. 3(2)).
- National option. "Member States may exempt offers" below "EUR 5 000 000 per issuer or offeror calculated over a period of 12 months" instead (Art. 3(2a)), and must notify the Commission and ESMA if they do (Art. 3(2b)).
- Counting. The total includes ongoing offers and offers in the previous 12 months, except offers with a prospectus or exempt under Art. 1(4) first subparagraph, and "all types and classes of securities offered" (Art. 3(2c)).
- National information document. For offers exempt under Art. 3(2) or (2a), "a Member State may require the issuer to file and make available to the public" either a document with the information in Art. 7(3) to (10) and (12), or a national document whose content is "equivalent to or lower than" Art. 7(4) to (10) and (12) (Art. 3(2d)).
- 150 persons. The prospectus obligation does not apply to "an offer of securities addressed to fewer than 150 natural or legal persons per Member State, other than qualified investors" (Art. 1(4)(b)). Offers under this exemption are left out of the Art. 3(2c) total.
- Crowdfunding. Offers through an authorised CSP up to the ECSPR EUR 5M limit are exempt under Art. 1(4)(k) (see #19).
- EU Growth issuance prospectus. The EU Growth prospectus (old Art. 15) was deleted and replaced by Art. 15a, which SMEs and some other issuers "may draw up" for an offer to the public, applying from 5 March 2026 (Reg. 2024/2809, Art. 4(2)).
- Voluntary prospectus. An exempt issuer may still draw up a prospectus voluntarily (Art. 4(1)), which is the way to passport.

### 3.2 National thresholds today

I did not find a current ESMA list of the Art. 3(2b) notifications, so each country below is based on its own legislation and regulator.

| | Threshold today | National information document | Notes |
|---|---|---|---|
| France | EUR 12M. The AMF says the threshold rose from EUR 8M to EUR 12M on 5 June 2026 and applies directly, "sans qu'un acte national soit nécessaire". It adds that the EUR 5M option "aurait supposé une décision positive de l'Etat membre" (AMF, Listing Act dossier, 2 December 2026). | Yes, the document d'information synthétique (DIS), RG AMF Art. 212-43 to 212-47, filed with the AMF before the offer. It does not apply to offers made exclusively through a crowdfunding service provider (Art. 212-43 I). | The RG AMF version in force on 11/09/2026 still says "inférieur à 8 000 000 euros" in Art. 211-2 I. The AMF says the RG "sera amendé en conséquence". |
| Czech Republic | EUR 12M, because no Czech law has lowered it yet. The ČNB wrote "Od 5. června 2026 pak platí limit 12 mil. EUR" and added that the Czech Republic can lower it to EUR 5M by statute (opinion RS2024-46, which the ČNB now marks as no longer current). | None in force today. | Government bill sněmovní tisk 143 would set the prospectus obligation from EUR 5M (new § 36) and require an "emisní dokument" for offers from EUR 1M to below EUR 5M (new § 36a). On 17 December 2026 it had passed the second reading and was waiting for the third. Not law yet. |
| Portugal | EUR 12M. CVM art. 109.º n.º 4, as amended by Decreto-Lei n.º 171/2026 of 26 August 2026: offers "cujo valor agregado total dos valores mobiliários oferecidos na União Europeia seja inferior a 12 000 000 €" are outside the public-offer title. The decree enters into force on the first day of the month after publication. | None found in the decree. I could not check CMVM regulations. | |
| Germany | EUR 12M. The old national exemption in § 3 WpPG is "(weggefallen)" and § 4(1) WpPG now applies to "Ein Anbieter, der die Ausnahme nach Artikel 3 Absatz 2 der Verordnung (EU) 2017/1129 in Anspruch nimmt". I found no German use of the EUR 5M option. | Yes, the Wertpapier-Informationsblatt (WIB), § 4 WpPG. BaFin must allow publication (§ 4(2)) and answers "innerhalb von zehn Arbeitstagen". At most "drei DIN-A4-Seiten", or up to four for electronic securities under the eWpG, with extra technical information (§ 4(3), (3a)). Not needed below EUR 100,000 or when a PRIIPs key information document must be published (§ 4(1)). | The old investor-limit rule in § 6 WpPG is also "(weggefallen)". WpPG last amended by the law of 4 February 2026 (BGBl. 2026 I Nr. 33). |
| Netherlands | EUR 12M. The ministerial regulation removing the old national EUR 5M exemption explains that "Nederland niet langer gebruik maakt van de lidstaatoptie om een lagere vrijstellingsgrens vast te stellen" and that offers "onder de € 12 miljoen zijn vrijgesteld van de prospectusplicht" (Stcrt. 2026, 32805). | Yes, new art. 5:4 Wft (Stb. 2026, 216): the offeror makes an informatiedocument available and sends it to the AFM before the offer, with the information in Art. 7(3) to (10) and (12) of the Prospectus Regulation. Advertising must say that no AFM-approved prospectus is needed. | In force from the day after Stb. 2026, 287 was issued ("Uitgegeven de achtentwintigste september 2026"), so 29 September 2026. |

### 3.3 What this means for a EUR 1-8M raise

Interpretation, for a raise of EUR 1-8M by one company:

- No prospectus in any of the five countries today, as long as the company stays below EUR 12M in the Union over 12 months and the offer is not passported (Art. 3(2)). This assumes the token is a security at all (section 1).
- But most countries now want their own short document. Germany needs a WIB that BaFin must allow. The Netherlands needs an informatiedocument sent to the AFM. France needs a DIS filed with the AMF. Portugal and the Czech Republic have none today.
- The threshold is one Union-wide total per issuer or offeror (Art. 3(2), (2a)). What the texts leave open is whether each host country's own document under Art. 3(2d) applies to a raise open to investors in several countries. That needs counsel.
- The Czech threshold may drop to EUR 5M. If tisk 143 passes, an offer in the Czech Republic loses the exemption once the issuer's total across the whole Union over 12 months reaches EUR 5M, even if the Czech part is smaller. From EUR 1M to below EUR 5M it would need an emisní dokument.
- Smaller rounds have alternatives. Fewer than 150 non-qualified investors per Member State is exempt under Art. 1(4)(b), and the ECSPR route under Art. 1(4)(k) is exempt up to EUR 5M (#19). Offers under Art. 1(4) do not count toward the EUR 12M total (Art. 3(2c)).
- Above EUR 12M, a prospectus is needed unless the offer fits an Art. 1(4) exemption, such as qualified investors only (a), fewer than 150 non-qualified investors per Member State (b), or at least EUR 100 000 per investor (d). These exemptions may be combined (Art. 1(6)). Otherwise a private SME can use the lighter EU Growth issuance prospectus (Art. 15a), which can be passported.
- Resales after lock-up count too. If the first raise used an Art. 1(4) exemption such as the 150-persons rule, "Any subsequent resale" of those securities "shall be considered as a separate offer" (Art. 5(1)). Interpretation: holders selling on Stellar's order book after lock-up need each sale to be exempt as well, or not to be an offer to the public. That is a question for counsel.

## 4. Is the DLT Pilot Regime relevant for secondary trading?

The DLT Pilot Regime (Regulation (EU) 2022/858) lets a "DLT multilateral trading facility" admit "DLT financial instruments" to trading (Art. 2(6), (11)). It is subject to MTF rules apart from specific exemptions (Art. 4(1)), and only "a legal person who is authorised as an investment firm, or authorised to operate a regulated market" can apply to run one (Art. 8(1)).

Art. 3(1) limits what can be admitted. The instruments must be:
- "(a) shares, the issuer of which has a market capitalisation, or a tentative market capitalisation, of less than EUR 500 million;"
- "(b) bonds, other forms of securitised debt, including depositary receipts in respect of such securities, or money market instruments, with an issue size of less than EUR 1 billion, excluding those that embed a derivative or incorporate a structure which makes it difficult for the client to understand the risk involved;" or
- "(c) units in collective investment undertakings" within limits.

The total market value of all DLT financial instruments on a DLT market infrastructure "shall not exceed EUR 6 billion" (Art. 3(2)). EUR-Lex shows no amendment to the Regulation so far.

Interpretation: the current dvdnd right is not a share and has no principal to repay, so it fits neither point (a) nor point (b) cleanly. A profit-linked bond (the #23 route) would be closer to point (b), but a coupon that depends on profit could be argued to be a structure that makes the risk hard to understand. That is a question for the DLT MTF operator and its regulator.

The Commission's proposal COM(2025) 943 would change this. Its explanatory memorandum says the product-specific threshold "would be removed", and the amending text says, for DLT Pilot Art. 3, "paragraph 1 is deleted" and raises the aggregate limit to EUR 100 billion. On 5 October 2026 the Presidency put a compromise text to the Council with a view to a general approach (Council document 13777/26). This is a step in an ongoing procedure, not adopted law.

Why the DLT Pilot at all, and not an ordinary MTF? CSDR Art. 3(2) says: "Where a transaction in transferable securities takes place on a trading venue the relevant securities shall be recorded in book-entry form in a CSD". A token that lives only on Stellar is not recorded in a CSD. The DLT Pilot lets the authority exempt a CSD running a DLT settlement system from CSDR Art. 3 (Art. 5(2)), and a DLT trading and settlement system combines an MTF with CSD-type settlement (Art. 6(1)). A DLT MTF on its own gets exemptions from MiFID rules (Art. 4), for example letting natural persons deal on own account as members (Art. 4(2)), but not from CSDR.

Interpretation: the DLT Pilot Regime is relevant only if dvdnd wants secondary trading on a regulated venue run by someone else, and in practice through a DLT trading and settlement system or a DLT MTF that settles through a DLT settlement system. It does not cover trading on Stellar's own order book, which is the open Art. 25 and MiFID Art. 1(7) question from #19. And dvdnd could not run a DLT MTF itself without becoming an investment firm or market operator.

---

## What this means for dvdnd

1. Build the right as a security. Issued in one of the #23 forms (eWpG Genussschein, French obligation on a DEEP, Czech dluhopis, Portuguese obrigação), the token is very likely a transferable security and moving it legally moves the right. Today's bare contract sits in between: it trades like a security, but it may fail the negotiability test and land under MiCA instead.
2. Do not rely on "it is only a contract". If the token is not a financial instrument, it is a MiCA crypto-asset, and the offeror (the company, or dvdnd if dvdnd is the offeror) would need a crypto-asset white paper before an offer to the public, unless an Art. 4(2) exemption applies. There is no route where neither regime applies.
3. For EUR 1-8M raises, use the Art. 3(2) exemption and budget for national documents. Below EUR 12M per issuer or offeror over 12 months, none of the five countries requires a prospectus today. Plan for a German WIB (BaFin approval, up to 10 working days), a Dutch informatiedocument sent to the AFM, and a French DIS filed with the AMF. dvdnd could generate a first draft of each from the data the registry already holds, but the issuer stays responsible for the content.
4. Track the 12-month total in the app. Art. 3(2c) counts ongoing offers, offers of the previous 12 months and all classes of securities, "per issuer or offeror". The `registry` or `offering` contract could expose a rolling 12-month total per company, and across all companies if dvdnd itself could be the offeror, so a raise that would cross EUR 12M (or EUR 5M in a country that opts for it) is blocked before it opens.
5. Start in one country. A single-country raise avoids the open question of how host-country documents stack. Portugal, Germany and the Netherlands have already written the new rules into national law. France's RG AMF still shows the old EUR 8M figure, and the Czech bill is pending, so check both again before a raise there.
6. Leave the DLT Pilot Regime out of the plan for now. The current instrument does not fit Art. 3(1), and dvdnd could not operate a DLT MTF itself. Revisit it if COM(2025) 943 is adopted, and only together with a licensed DLT trading and settlement system, or a DLT MTF that settles through a DLT settlement system.
7. Do not plan order-book trading after lock-up without an answer on resales. Under Art. 5(1) each resale of securities first offered under an Art. 1(4) exemption is a separate offer.

## Questions for counsel

1. In each target country, is the token as built today (a contractual profit share, `AUTH_REQUIRED`, holder cap, issuer clawback, transfer by moving the Stellar asset) a transferable security under MiFID II Art. 4(1)(44)? Does the answer change once the right is issued in one of the #23 forms?
2. Is a perpetual profit share without principal or vote "equivalent to shares" under Art. 4(1)(44)(a) in that country, or another kind of transferable security? Does that affect anything beyond MiFID, for example PRIIPs (recital 7 says assets held directly, "such as corporate shares or sovereign bonds, are not PRIIPs") or DLT Pilot Art. 3(1)?
3. If counsel concludes the token is not a financial instrument, which entity must draw up the MiCA white paper under Art. 4(1), the company or dvdnd?
4. For one raise open to investors in several Member States under Art. 3(2), does each host country's document apply (German WIB, Dutch informatiedocument, French DIS)? And if dvdnd acts as offeror for several companies, is the EUR 12M counted per issuer or across all of dvdnd's offers?
5. France: until the RG AMF is amended, does the DIS apply to offers between EUR 8M and EUR 12M?
6. Netherlands: does the art. 5:4 Wft informatiedocument also apply to offers exempt under Art. 1(4), for example the 150-persons exemption, since its wording covers any offer exempt from Art. 3(1)?
7. Is the token, and is each #23 form (in particular a profit-linked bond), a PRIIP under Art. 4(1) and (3) of Regulation (EU) No 1286/2014? If so, a key information document is needed before it is made available to retail investors (Art. 5(1)). In Germany it would replace the WIB (§ 4(1) Nr. 4 WpPG).
8. Czech Republic: if tisk 143 passes, from when does the EUR 5M threshold apply, and how does it treat an offer that is already running?
9. If holders resell on Stellar's order book after lock-up, is a visible order an offer to the public under Art. 2(d) and Art. 5(1), and does the holder cap keep each resale exempt?
10. Could a profit-linked bond be admitted to a DLT MTF under Art. 3(1)(b), or is a profit-dependent coupon "a structure which makes it difficult for the client to understand the risk involved"?

---

## Sources

EU legislation (EUR-Lex)
- Directive 2014/65/EU (MiFID II): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32014L0065
- Regulation (EU) 2023/1114 (MiCA): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32023R1114
- Regulation (EU) 2017/1129 (Prospectus Regulation), consolidated text of 5 June 2026: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02017R1129-20260605 (also https://eur-lex.europa.eu/eli/reg/2017/1129/2026-06-05/eng)
- Regulation (EU) No 909/2014 (CSDR): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32014R0909
- Regulation (EU) No 1286/2014 (PRIIPs): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32014R1286
- Regulation (EU) 2024/2809 (Listing Act): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32024R2809
- Regulation (EU) 2022/858 (DLT Pilot Regime): https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32022R0858 ; amendment history: https://eur-lex.europa.eu/legal-content/EN/ALL/?uri=CELEX:32022R0858
- COM(2025) 943: https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:52025PC0943
- Council document 13777/26 (Presidency note preparing the general approach, 5 October 2026): https://data.consilium.europa.eu/doc/document/ST-13777-2026-INIT/en/pdf

ESMA
- Guidelines on the qualification of crypto-assets as financial instruments, ESMA75453128700-1323 (Final Report, 17 December 2024): https://www.esma.europa.eu/sites/default/files/2024-12/ESMA75453128700-1323_Final_Report_Guidelines_on_the_conditions_and_criteria_for_the_qualification_of_CAs_as_FIs.pdf

France
- AMF, Le Listing Act (dossier, 2 December 2026): https://www.amf-france.org/fr/actualites-publications/dossiers-thematiques/listing-act
- RG AMF in force on 11/09/2026 (Art. 211-2, 212-43 to 212-47): https://www.amf-france.org/fr/eli/fr/aai/amf/rg/20260911/notes

Czech Republic
- ČNB opinion RS2024-46: https://www.cnb.cz/cs/dohled-financni-trh/legislativni-zakladna/stanoviska-k-regulaci-financniho-trhu/RS2024-46
- Sněmovní tisk 143, status: https://www.psp.cz/sqw/historie.sqw?o=10&T=143 ; text: https://www.psp.cz/sqw/text/tiskt.sqw?o=10&ct=143&ct1=0

Portugal
- Decreto-Lei n.º 171/2026: https://files.diariodarepublica.pt/1s/2026/08/16500/0001000051.pdf

Germany
- WpPG (consolidated): https://www.gesetze-im-internet.de/wppg/BJNR169810005.html ; § 4: https://www.gesetze-im-internet.de/wppg/__4.html

Netherlands
- Stcrt. 2026, 32805: https://zoek.officielebekendmakingen.nl/stcrt-2026-32805.html
- Stb. 2026, 216 (new art. 5:4 Wft): https://zoek.officielebekendmakingen.nl/stb-2026-216.html
- Stb. 2026, 287 (entry into force): https://zoek.officielebekendmakingen.nl/stb-2026-287.html

dvdnd repository
- README: https://github.com/forever8896/dvdnd/blob/main/README.md
- ARCHITECTURE: https://github.com/forever8896/dvdnd/blob/main/ARCHITECTURE.md
- app/src/lib/agreement.ts: https://github.com/forever8896/dvdnd/blob/main/app/src/lib/agreement.ts
- research_notes/profit-right-legal-form.md (#23) and research_notes/ecspr-crowdfunding-licence.md (#19)
