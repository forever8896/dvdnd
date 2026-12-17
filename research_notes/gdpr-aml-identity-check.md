# GDPR, AML and the Identity-Check Design

- **Date:** 18 December 2026
- **Jurisdiction scope:** EU GDPR territorial scope; EU AMLD, AMLR, MiCA and Transfer of Funds Regulation. The GDPR applies in the EEA under the relevant EEA framework. The applicable national AML implementation, competent authority and licensing perimeter depend on the legal entity, establishment and activities. No Member State-specific legal conclusion is made here.
- **Purpose:** Preliminary research to frame design and regulatory decisions, not legal advice. Qualified data-protection and financial-regulatory counsel must review the conclusions before production.

## Executive summary

1. The issuer's document identifier is currently transformed into an **unsalted SHA-256 hash used as a public Stellar account-data key**. It is not protected by Stellar account access controls. The key is retained after successful issuance. This is the clearest avoidable privacy weakness found in the implementation.
2. The credential leaf is not simply a hash of country and secret. The code computes `Poseidon(country, expiry, Poseidon(secret))`. The EDPB's final Guidelines 02/2025, paragraph 53, describe a much stronger condition for an erasure argument based on cryptographic commitments: a perfectly hiding scheme and deletion of the original data and witness. The repository does not establish that its Poseidon construction meets that condition, and the witness remains in browser storage after registration.
3. The `Registered` event publishes the Stellar investor address and nullifier together. It does **not** publish the credential leaf or its index. The public event therefore directly links the address and nullifier, but a direct on-chain leaf-to-wallet mapping should not be asserted without additional evidence.
4. Face matching and liveness may involve biometric data for uniquely identifying a person. Where GDPR Article 9 applies, an Article 9(2) condition is needed in addition to an Article 6 lawful basis. A vendor's consent screen or contract clause does not by itself establish that dvdnd has a valid basis.
5. Didit describes itself as a processor for customer verification workflows and an independent controller for specified security, fraud-prevention and model-improvement purposes. Its current published documents describe model training as enabled by default, an organisation-level opt-out, configurable verification-data retention and a distinct privacy-erasure process. The signed version and account settings must be checked.
6. AMLR Article 3(3)(h) expressly includes crowdfunding service providers and crowdfunding intermediaries from 10 July 2027. But the two categories have different definitions. The intermediary definition is tied to funders contributing by loans or donations. dvdnd's current profit-participation arrangement is not obviously either. The ECSPR crowdfunding-provider route depends on the instrument's classification and whether dvdnd performs the activities specified in that Regulation. This is not safely answered by saying that KYC or USDC use alone makes dvdnd an obliged entity.
7. MiCA's transfer service requires a service provided **on behalf of a client**. TFR applies to covered crypto-asset transfers involving an EU-established CASP or intermediary CASP. A direct person-to-person transfer without CASP involvement is excluded, but a transfer to or from a smart-contract address should not automatically be labelled person-to-person.
8. If an entity is an AML obliged entity, statutory recordkeeping may require retention of specified CDD and transaction evidence. It does not automatically require keeping every Didit session, biometric template or identity image indefinitely.

## 1. What the repository actually does

The analysis below is based on the implementation at the repository base commit used for this issue (`a519c2332b17f685aa1e8a88ae1f8ffd35edb8a3`). File links are pinned to that commit so the reviewed code can be identified.

| Data or operation | Implementation | Observed behaviour |
|---|---|---|
| Didit verification | [`app/src/lib/didit.ts`](https://github.com/forever8896/dvdnd/blob/a519c2332b17f685aa1e8a88ae1f8ffd35edb8a3/app/src/lib/didit.ts) | Reads the provider decision and derives a residence country and document identifier. |
| Identity claim key | [`app/src/lib/issuer.ts`](https://github.com/forever8896/dvdnd/blob/a519c2332b17f685aa1e8a88ae1f8ffd35edb8a3/app/src/lib/issuer.ts) | Creates `didit:` plus Base64(SHA-256(document identifier)) and uses that string as a Stellar `manageData` key. |
| Claim timestamp | Same issuer file | Writes the current timestamp as the `manageData` value. The successful issuance path does not remove this entry. |
| Credential leaf | [`app/src/lib/zk.ts`](https://github.com/forever8896/dvdnd/blob/a519c2332b17f685aa1e8a88ae1f8ffd35edb8a3/app/src/lib/zk.ts) and [`circuits/residence.circom`](https://github.com/forever8896/dvdnd/blob/a519c2332b17f685aa1e8a88ae1f8ffd35edb8a3/circuits/residence.circom) | Computes `Poseidon(country, expiry, Poseidon(secret))`. The browser creates the random secret; the issuer receives only its Poseidon commitment. |
| Credential event | [`contracts/contracts/gate/src/lib.rs`](https://github.com/forever8896/dvdnd/blob/a519c2332b17f685aa1e8a88ae1f8ffd35edb8a3/contracts/contracts/gate/src/lib.rs) | `CredentialAdded` publishes the index, leaf and Merkle root. |
| Registration event | Same gate contract | `Registered` publishes the investor address, nullifier and eligibility expiry in the same event. It does not include the credential leaf or index. |
| Browser credential | [`app/src/app/verify/page.tsx`](https://github.com/forever8896/dvdnd/blob/a519c2332b17f685aa1e8a88ae1f8ffd35edb8a3/app/src/app/verify/page.tsx) | Stores country, expiry, secret, leaf, index and Didit session ID in `localStorage`, keyed by Stellar wallet. The successful registration path does not remove the stored item. |
| Provider erasure | [`app/src/app/api/didit/erase/route.ts`](https://github.com/forever8896/dvdnd/blob/a519c2332b17f685aa1e8a88ae1f8ffd35edb8a3/app/src/app/api/didit/erase/route.ts) | Sends the `privacy_erasure` instruction after checking the registration and Didit session. The route returns `erased: true` if the deletion function does not throw. |

### 1.1 The document identifier is publicly exposed

The Didit module constructs the document identifier from the issuing state and document number, falling back to the Didit session ID if the document number is unavailable. Because that fallback is session-specific, it is not a stable cross-session identifier: the same document could produce a different claim key on a later verification if Didit does not return its document number. The issuer then computes an ordinary SHA-256 digest of that identifier and uses the digest in a `manageData` key.

This is **not a keyed hash**. The public account-data key is visible on Stellar. The Manage Data operation record exposes the entry's `name` and `value`, and Stellar's Accounts API exposes account data. A later deletion removes the current account-data entry but does not rewrite the earlier successful operation in the public ledger history. ([Stellar Manage Data operation](https://developers.stellar.org/docs/data/apis/horizon/api-reference/resources/operations/object/manage-data); [Stellar Accounts API](https://developers.stellar.org/docs/data/apis/horizon/api-reference/resources/accounts)) The timestamp value is also stored in the public account data. The code attempts best-effort cleanup of the claim entry if credential insertion fails; the cleanup error is swallowed, so failure cleanup is not guaranteed. The entry is not removed on the successful path.

For a document identifier with a guessable structure, an unsalted digest can be vulnerable to guessing or cross-referencing. If the fallback is a random session identifier, that particular input may be harder to guess, but the public deterministic key is still a persistent identifier. The two cases should not be treated as equally exposed.

The repository has no application database schema or existing database integration for this claim registry. An off-chain replacement therefore requires an explicit storage choice; it is not a drop-in change to an existing database.

### 1.2 The leaf and nullifier are different commitments

The circuit and browser code show:

- Secret commitment: `Poseidon(secret)`.
- Leaf: `Poseidon(country, expiry, Poseidon(secret))`.
- Nullifier: `Poseidon(secret, scope)`, where the platform scope is fixed by the gate contract.

The browser holds the secret and the credential data. The ZK proof hides the private country, expiry and secret from the verifier, but its public inputs include the root, time, nullifier, address hash and scope. The contract recomputes the address hash from the investor address.

The registration event therefore associates the wallet address with the nullifier. However, it does not include the leaf or its tree index. The public `verify_and_register` contract invocation also takes both `investor` and `nullifier` as arguments. Removing fields from the `Registered` event alone would therefore not conceal those values from publicly inspectable transaction data. A relationship between the leaf and a particular wallet may be available through browser storage, issuer records or transaction context; the code reviewed does not place a direct leaf-to-wallet mapping in the `Registered` event.

## 2. GDPR: scope, personal data and identifiability

### 2.1 Territorial scope must be established

GDPR Article 3 applies where processing takes place in the context of an establishment of a controller or processor in the Union. It can also apply to a controller or processor outside the Union where processing relates to offering goods or services to data subjects in the Union or monitoring their behaviour there.

The project's EU-facing activity, the location of the actual controller and processor, and any relevant establishments must therefore be confirmed. It is not enough to infer GDPR scope solely from the fact that the platform uses Stellar or Didit. ([GDPR, Article 3](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng))

### 2.2 Which records may be personal data?

GDPR Article 4(1) defines personal data broadly. Article 4(5) defines pseudonymisation; pseudonymised data remains personal data where the person can still be identified using additional information or other reasonably likely means. ([GDPR, Article 4](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng))

- **Document-key hash:** personal data for the issuer is a strong risk because the issuer derives it from the source document identifier and can recompute it. Its current public placement makes it an especially poor privacy design.
- **Wallet address:** likely personal data for the controller where it is associated with an investor, account, eligibility or financial activity.
- **Nullifier:** potentially personal data because it is a persistent, deterministic value that singles out the credential's registration. In this implementation it is published in the same event as the investor address.
- **Credential leaf:** potentially personal data for the issuer or another actor able to connect the leaf to the person through the secret, browser record, issuer record or other reasonably likely information. The absence of a name in the leaf is not decisive.
- **Country and expiry:** private circuit inputs, but they can contribute to identification if disclosed or combined with other records.
- **ZK proof:** reduces the information disclosed to the verifier. It does not automatically anonymise the wallet address, nullifier, issuer records or other surrounding processing.

### 2.3 CJEU guidance: Breyer and SRB

In **Breyer (C-582/14, 19 October 2016)**, the CJEU held that a dynamic IP address can be personal data for a website operator where the operator has legal means reasonably likely to identify the user using additional information held by an internet service provider. The relevant issue is not simply whether the record contains a name. ([CJEU, Breyer, C-582/14](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62014CJ0582))

In **EDPS v SRB (C-413/23 P, 4 September 2025)**, the Court clarified that pseudonymised data may, depending on the circumstances, cease to be personal data from a recipient's perspective if effective technical and organisational measures prevent that recipient from identifying the data subject, including by cross-checking with other information. The Court did **not**, however, finally decide whether Deloitte could identify the individuals in that case: it set aside the General Court judgment and remitted the unresolved factual issue. Separately, for the controller's transparency duty, the Court held that identifiability is assessed at the time of collection and from the controller's perspective, before a subsequent transfer. Although the case arose under Regulation (EU) 2018/1725 rather than the GDPR, the Court expressly said that the personal-data definitions in that Regulation and GDPR Article 4(1) are essentially identical and must be interpreted in the same way. The reasoning is therefore directly relevant to GDPR analysis, while not being a judgment applying the GDPR itself. ([CJEU, EDPS v SRB, C-413/23 P, paragraphs 52, 75–86, 99–112 and 118–122](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62023CJ0413))

For dvdnd, the controller cannot assume the data is anonymous merely because public ledger observers may lack the investor's browser secret. The issuer has the claim-key mechanism, and the investor's browser retains a credential object. Conversely, the note should not claim that every validator or third-party recipient necessarily has the same ability to identify an investor as the issuer. The assessment depends on the actor, the information available and reasonably likely means of attribution.

### 2.4 Apply the final EDPB blockchain guidance to both hash types

The EDPB's final **Guidelines 02/2025 on processing of personal data through blockchain technologies**, version 2.0, were adopted on 7 July 2026. The final version, not the earlier consultation draft, should be used. ([EDPB, final Guidelines 02/2025, version 2.0](https://www.edpb.europa.eu/system/files/2026-07/edpb_guidelines_202502_blockchain_v2_en.pdf))

**Paragraph 52 — hashing personal data.** The EDPB describes an architecture in which a salted or keyed hash is on-chain while the source data and a sufficiently strong secret key or random salt are kept confidential off-chain. The hash remains personal data. Its linkability may be reduced after deletion of the key or salt, subject to the assumptions and safeguards described by the EDPB. The guidance says unsalted or unkeyed hashes should generally not be considered sufficient to protect personal data on a public blockchain.

The current `claimKey` is an unsalted, unkeyed SHA-256 digest of the document identifier. It does not match the protective architecture described in paragraph 52.

**Paragraph 53 — cryptographic commitments.** The EDPB's erasure example requires a perfectly hiding, state-of-the-art commitment scheme and deletion of both the original data and its witness. A one-way hash is not automatically a perfectly hiding commitment.

The repository uses Poseidon hashes to construct the leaf, but it provides no cryptographic analysis establishing that this design satisfies the EDPB's perfectly-hiding condition. The browser also retains the secret witness in `localStorage` after successful registration. It would therefore be inaccurate to claim that deletion of the Didit session makes the existing leaf useless or anonymous under paragraph 53.

**Paragraph 56 — privacy-enhancing technologies.** The EDPB recognises that zero-knowledge proofs and other privacy-enhancing technologies can reduce risks, but says they must be carefully tested and accompanied by technical and organisational measures. ZK is a risk-reduction measure, not a substitute for a complete GDPR assessment.

## 3. Biometric data, lawful basis and erasure

### 3.1 Face matching may be special-category processing

GDPR Article 4(14) defines biometric data as personal data resulting from specific technical processing of physical, physiological or behavioural characteristics that allows or confirms unique identification. Article 9(1) prohibits processing biometric data for the purpose of uniquely identifying a natural person unless an Article 9(2) exception applies. ([GDPR, Articles 4(14) and 9](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng))

Didit's current Verification Privacy Notice describes facial-geometry processing and comparison of a selfie or face image with the portrait on an identity document to verify that it is the same person. That workflow is likely to involve biometric data for unique identification. The actual configured workflow and the data returned to dvdnd must be confirmed. ([Didit Verification Privacy Notice, sections 3 and 5](https://didit.me/terms/verification-privacy-notice/))

A lawful basis under Article 6 is required separately from an applicable Article 9(2) condition. Explicit consent under Article 9(2)(a) is one possible condition. Where consent is relied on, it must meet GDPR Articles 4(11) and 7, including being freely given, specific, informed and unambiguous; the EDPB's final Guidelines 02/2025, paragraphs 70–71, reiterate these requirements. A consent statement in a vendor's interface does not by itself establish that the relevant controller obtained valid consent for its own purposes. Counsel should identify the actual Article 6 basis and Article 9 condition for each controller and each processing purpose. ([GDPR, Articles 4(11), 6, 7 and 9](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng); [EDPB Guidelines 02/2025, paragraphs 70–71](https://www.edpb.europa.eu/system/files/2026-07/edpb_guidelines_202502_blockchain_v2_en.pdf))

### 3.2 Erasure does not erase ledger records

GDPR Article 17 provides a right to erasure subject to defined exceptions, including processing necessary to comply with a legal obligation under Article 17(3)(b), or for the establishment, exercise or defence of legal claims under Article 17(3)(e). These exceptions are not blanket permissions to retain every record. ([GDPR, Article 17](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng))

Articles 5, 6 and 25 require purpose limitation, data minimisation, storage limitation, a lawful basis and data protection by design and default. Article 35 requires a DPIA where processing is likely to result in high risk. ([GDPR, Articles 5, 6, 25 and 35](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng))

A Didit privacy-erasure instruction cannot erase the Stellar `manageData` key, the `CredentialAdded` event, the `Registered` event, or the browser's local copy. Deleting off-chain information may reduce linkability, but it does not prove that public ledger data is anonymous where other copies, witnesses, mappings or cross-referencing information remain.

The EDPB's guidance requires controllers to address data-subject rights in the actual design. Paragraph 63 explains that preventing future identification through erasure of off-chain data may be possible, depending on the exact method and facts, but the measure must be effective. Paragraphs 64–65 also warn about future transaction-linking and public metadata. The fact that a blockchain is difficult to amend is not, by itself, a GDPR solution.

### 3.3 What the current deletion code proves

The application sends Didit a `privacy_erasure` instruction after successful on-chain registration. In `app/src/lib/didit.ts`, the deletion function accepts any successful HTTP response and also accepts HTTP 404 without inspecting a separate purge-completion receipt. The API route then returns `erased: true`, and the browser displays the erased state when the route returns success.

Didit's published Business Terms § 6.6 and DPA § 10 distinguish an accepted request from completed deletion: an accepted request remains `deletion requested` until every in-scope store confirms purge or approved beyond-use handling. A 404 may indicate that the session is already absent at the endpoint; it is not independent evidence that every relevant store has completed purge.

The application should therefore not describe its UI flag as proof that Didit has completed every in-scope deletion. Obtain provider confirmation or use a documented provider status mechanism. ([Didit Business Terms and DPA, §§ 6.6 and 10](https://didit.me/terms/business/); [deletion implementation](https://github.com/forever8896/dvdnd/blob/a519c2332b17f685aa1e8a88ae1f8ffd35edb8a3/app/src/lib/didit.ts); [deletion route](https://github.com/forever8896/dvdnd/blob/a519c2332b17f685aa1e8a88ae1f8ffd35edb8a3/app/src/app/api/didit/erase/route.ts))

The browser-side credential is a separate retention location. After successful registration, the application does not remove the saved credential object from `localStorage`; that object includes the secret and Didit session ID. The session ID should not remain longer than necessary, and the credential should be removed after the registration transaction has succeeded and the application no longer needs the secret for a retry. Do not clear it before successful registration, because a failed registration may require a retry. ([Verification page](https://github.com/forever8896/dvdnd/blob/a519c2332b17f685aa1e8a88ae1f8ffd35edb8a3/app/src/app/verify/page.tsx))

## 4. Didit roles, DPA and international transfers

### 4.1 Controller and processor roles

Under GDPR Article 4(7), a controller determines the purposes and means of processing. Under Article 4(8), a processor processes personal data on behalf of a controller. Article 28 requires a binding controller-processor agreement with specified terms. ([GDPR, Articles 4 and 28](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng))

The entity that decides why investors are verified, which eligibility rules apply, how the results are used and what records dvdnd keeps is likely a controller for those activities. The platform operator, issuing entity, issuer company, foundation and other participants must be assessed by their actual decisions and activities. Contractual labels alone do not determine the GDPR roles.

Didit's published Business Terms and DPA, effective 12 November 2026, describe the client as controller and Didit as processor for the Services. They also describe Didit as an independent controller for specified security and fraud-prevention processing involving aggregated or pseudonymised data. Didit's Privacy Policy separately describes its role for verification workflows and for its own security, fraud-network and model-improvement purposes. ([Didit DPA, §§ 2–3 and 6](https://didit.me/terms/business/); [Didit Privacy Policy, sections 2 and 11](https://didit.me/terms/privacy-policy/))

The current Business Terms § 7.2 and DPA § 6 state that model training and improvement using anonymised or pseudonymised data is enabled by default, with an organisation-level opt-out. The opt-out does not delete verification records or reverse model updates already incorporated before it took effect. Confirm the dvdnd account's setting and obtain written confirmation of which data and processing purposes apply to the actual workflow. ([Didit Business Terms, § 7.2, and DPA, § 6](https://didit.me/terms/business/); [Didit Privacy Policy, section 11](https://didit.me/terms/privacy-policy/); [Didit opt-out instructions](https://help.didit.me/data-privacy/opt-out-of-model-training))

### 4.2 Fraud network and retention settings

The Didit Verification Privacy Notice describes a fraud network that is optional for customers. It applies only where the customer joins and its plan includes the service. The notice says network entries may be retained for up to 24 months from the latest report and then deleted 30 days later. It separately says records of network checks are retained for 24 months even if the underlying verification is deleted earlier. Entries associated with a deleted verification are deleted unless another live verification or blocklist entry still reports the same identifier.

This should not be described as an inevitable consequence of every dvdnd verification. Confirm whether the dvdnd organisation has joined the network and which configuration is enabled. ([Didit Verification Privacy Notice, section 4](https://didit.me/terms/verification-privacy-notice/))

The same notice describes verification-data retention as configurable by application, subject to plan maximums: 12 months on Free, five years on Growth, ten years on Scale and as agreed on Enterprise, with a shorter customer-configured period possible. These are vendor retention settings, not a statement that dvdnd is legally required to retain data for those periods. Confirm the actual plan, application setting, signed Order Form and deletion instructions. ([Didit Privacy Policy, section 8](https://didit.me/terms/privacy-policy/); [Didit Verification Privacy Notice, section 9](https://didit.me/terms/verification-privacy-notice/))

### 4.3 Data-processing agreement and transfers

The signed DPA should cover the matters required by GDPR Article 28, including documented instructions, confidentiality, security, subprocessors, assistance with data-subject rights, breach support, DPIA assistance, deletion or return of data, and audit information.

GDPR Articles 44–49 govern transfers of personal data to third countries. Didit's current DPA § 8 states that its primary processing infrastructure is hosted inside the EEA. Transfers outside the EEA by Didit or its subprocessors are stated to rely on an applicable lawful mechanism, such as EU Standard Contractual Clauses, an adequacy decision, or the UK or Swiss instruments where relevant, with transfer-impact assessments where required. This is a statement in the published DPA, not proof of the exact locations or transfer path used for dvdnd. Obtain the account-specific subprocessor list, processing locations, transfer mechanism and any required supplementary measures. ([GDPR, Articles 28 and 44–49](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng); [Didit DPA, §§ 7–8](https://didit.me/terms/business/); [Didit Sub-processors](https://didit.me/terms/sub-processors/))

### 4.4 Contract change effective 1 January 2027

Didit's current Business Terms § 6.3 says that, from **1 January 2027**, a client may not resell, sublicense or otherwise make the Services available to third parties for their own use, including embedding the service in a product offered to business customers, without a signed reseller agreement or other written agreement expressly allowing it.

Because dvdnd's investor-verification flow is part of a platform that serves issuer businesses, counsel should determine whether the arrangement falls within this clause. Obtain written confirmation or the required agreement from Didit before 1 January 2027; do not assume the standard processor DPA alone grants reseller rights. ([Didit Business Terms, § 6.3, effective 12 November 2026](https://didit.me/terms/business/))

## 5. Is dvdnd an AML obliged entity?

### 5.1 Current EU framework before 10 July 2027

As at **18 December 2026**, Directive (EU) 2015/849 (AMLD) remains formally in force and continues to provide the relevant EU baseline as implemented in the applicable Member State. Its current consolidated text is dated **30 December 2024**, and it includes crypto-asset service providers within the financial-institution perimeter through Articles 2(1)(2) and 3(2)(g). ([AMLD, consolidated text of 30 December 2024, Articles 2 and 3](https://eur-lex.europa.eu/eli/dir/2015/849/2024-12-30/eng))

However, Directive (EU) 2024/1640 (AMLD6) is already in force. Member States must transpose most of it by **10 July 2027**; Article 78 sets earlier deadlines for certain provisions, including 10 July 2025 for Article 74 and 10 July 2026 for Articles 11, 12, 13 and 15, and a later deadline for Article 18. AMLD6 repeals AMLD 2015/849 with effect from **10 July 2027**. The applicable national position on 18 December 2026 therefore depends on which AMLD6 provisions the relevant Member State has already transposed and brought into force. Counsel must check the national implementing measures, not rely only on the consolidated text of AMLD 2015/849. ([AMLD6, Articles 77–78](https://eur-lex.europa.eu/eli/dir/2024/1640/oj/eng))

Performing KYC voluntarily, using Didit or screening wallet addresses does not by itself make dvdnd an obliged entity. The legal entity and the services it actually provides must fall within an obliged-entity category under the law applicable to it.

### 5.2 AMLR application date and crowdfunding categories

Regulation (EU) 2024/1624 (AMLR) generally applies from **10 July 2027**. Article 90 delays the application of the specific football-related categories in Article 3(3)(n) and (o) until 10 July 2029; the crowdfunding category in Article 3(3)(h) is not subject to that 2029 delay. ([AMLR, Article 90](https://eur-lex.europa.eu/eli/reg/2024/1624/oj/eng))

Article 3(3)(h) lists both crowdfunding service providers and crowdfunding intermediaries as obliged entities. The definitions in Article 2(1)(15) and (16) must be applied separately:

- A **crowdfunding service provider** is the provider defined by Article 2(1)(e) of the European Crowdfunding Service Providers Regulation (ECSPR). That definition refers to a legal person providing crowdfunding services and authorised under ECSPR Article 12.
- A **crowdfunding intermediary** is an undertaking other than a crowdfunding service provider that matches or facilitates the matching of project owners and funders through an internet-based information system. The definition describes funders as contributing through loans, with or without interest, or donations, including donations that provide a non-material benefit. ([AMLR, Articles 2(1)(15)–(16) and 3(3)(h)](https://eur-lex.europa.eu/eli/reg/2024/1624/oj/eng))

### 5.3 Apply those definitions to dvdnd's actual product

ECSPR Article 2(1)(a) defines crowdfunding services to include (i) facilitating loans, or (ii) placing transferable securities and admitted instruments for crowdfunding purposes without a firm commitment basis **and** receiving and transmitting client orders in relation to those instruments. ECSPR Article 2(1)(b) defines a loan by an unconditional obligation to repay the agreed amount plus accrued interest. Article 2(1)(e) defines the authorised crowdfunding service provider, and Article 12 provides the authorisation requirement. ([ECSPR, Articles 2 and 12](https://eur-lex.europa.eu/eli/reg/2020/1503/oj/eng))

The repository's current agreement describes a company committing a percentage of audited net profit to token holders, paid in USDC. It does not state an unconditional obligation to repay the investor's principal. The investor receives a transferable profit-participation token and a contractual profit right. On the facts presently documented, that arrangement is not obviously an ECSPR loan as defined in Article 2(1)(b), and it is not obviously a donation because the funder receives an economic profit-participation right rather than a non-material benefit. ([Agreement implementation](https://github.com/forever8896/dvdnd/blob/a519c2332b17f685aa1e8a88ae1f8ffd35edb8a3/app/src/lib/agreement.ts); [Architecture](https://github.com/forever8896/dvdnd/blob/a519c2332b17f685aa1e8a88ae1f8ffd35edb8a3/ARCHITECTURE.md))

This produces two separate questions:

1. **Crowdfunding intermediary:** On the current documented profit-participation terms, the Article 2(1)(16) intermediary definition does not obviously fit because that definition specifies loans or donations. If the legal or economic substance of a particular raise is different, the result may change. Recital 16 states that all crowdfunding platforms, including those already licensed under ECSPR, should be subject to Union AML/CFT legislation. Recital 17 explains that unlicensed crowdfunding intermediaries should also be covered. These recitals show the legislature's intention to cover both licensed ECSPR providers and certain unlicensed matchmakers. They must, however, be read consistently with the operative definitions in Article 2: Recital 17 does not remove the crowdfunding-intermediary definition's express loan-or-donation requirement.
2. **Crowdfunding service provider:** This route depends on whether the profit-participation token is a transferable security or admitted instrument for crowdfunding purposes, and whether dvdnd performs both the relevant placement and reception/transmission activities. Those questions overlap with Issues [#18](https://github.com/forever8896/dvdnd/issues/18) and [#19](https://github.com/forever8896/dvdnd/issues/19). The ECSPR definition of a crowdfunding service provider also contains an authorisation requirement. The consequences of providing an activity that ought to be authorised without holding that authorisation require a separate perimeter opinion; lack of a licence should not be used as a reason to ignore a possible licensing breach.

The current investor interface calls the offering contract using the investor's signer, and the investor confirms the transaction with their wallet. That fact is relevant to the reception/transmission analysis but does not, by itself, settle the legal classification. ([Investment flow](https://github.com/forever8896/dvdnd/blob/a519c2332b17f685aa1e8a88ae1f8ffd35edb8a3/app/src/components/invest-modal.tsx))

**Conclusion:** The earlier draft was too general when it said that AMLR status depends only on the legal entity and activity. Article 3(3)(h) must be analysed expressly. On the current documented profit-right terms, the unlicensed crowdfunding-intermediary definition is not an obvious fit; the securities-based crowdfunding-service-provider route requires the separate ECSPR/MiFID classification and service-activity analysis. Counsel must give a written conclusion before the platform is marketed to EU users or launched in the EU.

### 5.4 Who counts as the customer under AMLR?

If dvdnd is within the crowdfunding category, AMLR Article 19(6)(e) states that both the natural or legal person seeking funding and the person providing funding through the crowdfunding platform are customers for the purposes of the due-diligence chapter. That is a specific rule and should not be replaced with a generic statement that only investors are customers. ([AMLR, Article 19(6)(e)](https://eur-lex.europa.eu/eli/reg/2024/1624/oj/eng))

## 6. MiCA and USDC transfer obligations

### 6.1 First separate financial-instrument tokens from USDC

MiCA Article 2(4)(a) excludes crypto-assets that qualify as financial instruments. Whether dvdnd's profit-participation token is a transferable security or other financial instrument is the subject of Issue #18 and is not resolved by this note. ([MiCA, Articles 2(4)(a) and 3](https://eur-lex.europa.eu/eli/reg/2023/1114/oj/eng))

That exclusion for a company token does not by itself answer the treatment of USDC transfers. The transfer-service analysis must consider the asset being transferred, the actor providing the service and whether the service is provided on behalf of a client.

### 6.2 MiCA transfer service perimeter

MiCA Article 3(1)(16)(j) lists providing transfer services for crypto-assets on behalf of clients as a crypto-asset service. Article 3(1)(26) defines that service as providing, on behalf of a natural or legal person, a transfer of crypto-assets from one distributed-ledger address or account to another. A CASP is a person whose professional business is providing one or more crypto-asset services and who is allowed to provide them in accordance with Article 59. ([MiCA, Article 3(1)(15), (16)(j) and (26)](https://www.esma.europa.eu/publications-and-data/interactive-single-rulebook/mica/article-3-definitions); [MiCA, Article 59](https://eur-lex.europa.eu/eli/reg/2023/1114/oj/eng))

The existence of a smart contract or a USDC transfer does not by itself prove that dvdnd provides a transfer service on behalf of a client. The assessment must establish who initiates, controls, arranges, executes, signs and receives each transfer, whether a person acts professionally, and whether a regulated CASP or intermediary is involved. MiCA Recital 22 states that the Regulation applies to crypto-asset services and activities performed, provided or controlled, directly or indirectly, by natural or legal persons and certain other undertakings, including where part of the activity is performed in a decentralised manner; services provided in a fully decentralised manner without any intermediary should not fall within its scope. ([MiCA, Recital 22](https://eur-lex.europa.eu/eli/reg/2023/1114/oj/eng)) For the TFR, Recital 21 clarifies that persons providing only ancillary infrastructure, including software developers enabling another entity to provide transfer services, should not fall within the Regulation unless they perform transfers of crypto-assets. This is not a blanket exemption if dvdnd itself performs the transfers. ([TFR, Recital 21](https://eur-lex.europa.eu/eli/reg/2023/1113/oj/eng))

### 6.3 Transfer of Funds Regulation (TFR)

The TFR has applied since **30 December 2024**. Article 2(1) applies to covered crypto-asset transfers where the CASP or intermediary CASP of either the originator or the beneficiary has its registered office in the Union. Article 3(10) defines a transfer of crypto-assets by reference to at least one CASP acting on behalf of the originator or beneficiary. Article 3(13) defines a person-to-person crypto-asset transfer as one without the involvement of any CASP; Article 2(4)(b) excludes that transfer from the TFR. Article 2(4) also expressly treats MiCA electronic money tokens as crypto-assets under the TFR. Accordingly, EMT status alone is not a reason to assume USDC transfers fall outside the TFR; the relevant token and CASP roles still need to be identified. ([TFR, Articles 2, 3 and 40](https://eur-lex.europa.eu/eli/reg/2023/1113/oj/eng); [MiCA, Article 3(1)(7)](https://eur-lex.europa.eu/eli/reg/2023/1114/oj/eng))

Where a covered CASP is involved, Articles 14–16 require the relevant originator and beneficiary information to be obtained, verified where required, and transmitted. Article 19 addresses intermediary CASPs. Article 26 requires covered CASPs to retain the specified transfer information for five years, subject to the deletion and national-law provisions in that Article. ([TFR, Articles 14–16, 19 and 26](https://eur-lex.europa.eu/eli/reg/2023/1113/oj/eng))

The person-to-person exclusion should not be applied merely because a user signs a wallet transaction. An investor-to-smart-contract escrow transfer, a smart-contract payment to a company, and a dividend claim from a vault are not automatically person-to-person transfers. The actual service model and whether a CASP acts on behalf of either side must be assessed for each flow.

### 6.4 Map the actual USDC flows

The current architecture describes at least these separate flows:

| Flow | What the code/architecture shows | Regulatory question |
|---|---|---|
| Investor wallet → offering escrow | The investor uses the investment interface and signs the `offering.invest` transaction. | Does any CASP provide a transfer service on behalf of the investor or platform? Is dvdnd itself acting as a service provider? |
| Offering escrow → company | The offering contract releases funds to the company when the raise is finalised successfully. | Who controls or provides this release, and is any professional intermediary providing a transfer service? |
| Company → dividend vault | The company initiates the USDC distribution for the relevant period. | Is the company using a CASP, or is another provider acting on its behalf? |
| Dividend vault → investor | The investor claims USDC from the vault. | Is any CASP involved in the transfer on behalf of either party? |
| Fiat/on-ramp or off-ramp → wallet | The architecture anticipates anchors or other providers for production money movement. | Identify each provider, its establishment, regulatory status and customer relationship. |

The investor signing directly with their wallet is relevant, but not conclusive. The platform's role in arranging offers, facilitating funding, operating contracts and connecting to any anchor or CASP must be assessed separately. A P2P exception is available only where the transfer is genuinely person-to-person and no CASP is involved; it should not be assumed for every smart-contract interaction.

## 7. AML recordkeeping and Didit deletion

### 7.1 Current AMLD retention

Under the consolidated AMLD Article 40, obliged entities must retain copies of specified customer-due-diligence documents and information, and supporting evidence and transaction records, generally for five years after the end of the business relationship or the date of the occasional transaction. Any additional period must be grounded in the applicable national law and the necessity and proportionality requirements in Article 40. ([AMLD, Article 40, consolidated text of 30 December 2024](https://eur-lex.europa.eu/eli/dir/2015/849/2024-12-30/eng))

### 7.2 AMLR retention from 10 July 2027

AMLR Article 77 requires obliged entities to retain specified CDD information, assessments, suspicious-transaction records and supporting transaction evidence. The ordinary period is five years from termination of the business relationship, the occasional transaction or refusal to enter into a relationship or transaction. A competent authority may require a further period of up to five years on a case-by-case basis where necessary for AML/CFT purposes.

Article 77(2) permits references instead of copies only if the information can be provided immediately to competent authorities and cannot be modified or altered, with the relevant categories and retrieval procedures set out in internal procedures. That is not permission to retain a pointer that cannot retrieve the necessary evidence. ([AMLR, Article 77](https://eur-lex.europa.eu/eli/reg/2024/1624/oj/eng))

### 7.3 TFR retention

If a CASP is within TFR scope, Article 26 requires it to retain the information specified in Articles 14–16 for five years. On expiry, personal data must be deleted unless applicable national law provides for further retention under the conditions in Article 26. This is a duty of the covered service providers and is not automatically a duty of every wallet application or smart-contract developer. ([TFR, Article 26](https://eur-lex.europa.eu/eli/reg/2023/1113/oj/eng))

### 7.4 What this means for Didit deletion

If dvdnd or an issuing entity is an obliged entity, immediate deletion of every item of CDD evidence may conflict with the applicable recordkeeping duty. If it is not an obliged entity, the AML retention rules do not create a general obligation to keep every Didit session. Other laws, legal claims or contractual duties may still require specific records to be retained.

The correct design is a record-by-record retention schedule: identify which entity is responsible, which evidence is legally required, the legal start and end dates for retention, who may access it, and how it is deleted at expiry. Keep required records securely off-chain. Do not retain raw biometric or identity material merely because it might be useful later.

## 8. Primary sources

### GDPR and data protection

- [Regulation (EU) 2016/679 (GDPR)](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng) — Articles 3–6, 9, 17, 25, 28, 32, 35 and 44–49.
- [CJEU, Breyer, C-582/14](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62014CJ0582) — dynamic IP addresses and identifiability.
- [CJEU, EDPS v SRB, C-413/23 P](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62023CJ0413) — pseudonymised data, controller and recipient perspectives.
- [EDPB, Guidelines 02/2025 on processing personal data through blockchain technologies, final version 2.0](https://www.edpb.europa.eu/system/files/2026-07/edpb_guidelines_202502_blockchain_v2_en.pdf) — adopted 7 July 2026; see in particular paragraphs 50, 52–56, 63–65 and 70–71.
- [European Commission, Standard Contractual Clauses](https://commission.europa.eu/publications/standard-contractual-clauses-international-transfers_en) — international transfer safeguards.

### Stellar implementation references

- [Stellar Manage Data operation object](https://developers.stellar.org/docs/data/apis/horizon/api-reference/resources/operations/object/manage-data) — operation records expose the data-entry name and value.
- [Stellar Accounts API](https://developers.stellar.org/docs/data/apis/horizon/api-reference/resources/accounts) — account data is exposed through the account resource.

### Didit contractual and privacy documents

- [Didit Business Terms and Conditions and DPA](https://didit.me/terms/business/) — current published version effective 12 November 2026; verify the version accepted by the actual customer account.
- [Didit Privacy Policy](https://didit.me/terms/privacy-policy/) — current published version, including roles, retention and model-training opt-out.
- [Didit Verification Privacy Notice](https://didit.me/terms/verification-privacy-notice/) — verification data, biometric processing, fraud-network operation and deletion.
- [Didit Sub-processors](https://didit.me/terms/sub-processors/) — identify actual processors and processing locations.
- [Didit model-training opt-out instructions](https://help.didit.me/data-privacy/opt-out-of-model-training) — account-level setting; confirm the actual account state.

### AML, crowdfunding, markets and transfers

- [AMLD, Directive (EU) 2015/849, consolidated 30 December 2024](https://eur-lex.europa.eu/eli/dir/2015/849/2024-12-30/eng) — Articles 2, 3 and 40.
- [AMLD6, Directive (EU) 2024/1640](https://eur-lex.europa.eu/eli/dir/2024/1640/oj/eng) — Articles 77 and 78; repeal and national transposition timetable.
- [AMLR, Regulation (EU) 2024/1624](https://eur-lex.europa.eu/eli/reg/2024/1624/oj/eng) — Articles 2, 3, 19, 77 and 90; Recitals 16 and 17.
- [European Crowdfunding Service Providers Regulation (EU) 2020/1503](https://eur-lex.europa.eu/eli/reg/2020/1503/oj/eng) — Articles 2 and 12.
- [MiFID II, Directive 2014/65/EU](https://eur-lex.europa.eu/eli/dir/2014/65/oj/eng) — Article 4(1)(44) and Annex I, Section A, points 1 and 7.
- [ESMA Q&A on ECSPR placement and reception/transmission of orders](https://www.esma.europa.eu/publications-data/questions-answers/2052) — official supervisory interpretation of the joint activities in ECSPR Article 2(1)(a)(ii).
- [MiCA, Regulation (EU) 2023/1114](https://eur-lex.europa.eu/eli/reg/2023/1114/oj/eng) — Articles 2, 3 and 59; Recital 22.
- [ESMA MiCA Article 3, interactive single rulebook](https://www.esma.europa.eu/publications-and-data/interactive-single-rulebook/mica/article-3-definitions) — transfer-service and CASP definitions.
- [Transfer of Funds Regulation (EU) 2023/1113](https://eur-lex.europa.eu/eli/reg/2023/1113/oj/eng) — Recital 21; Articles 2, 3, 14–16, 19, 26 and 40.

---

## What this means for dvdnd

1. **Remove the public document hash from the issuer account.** In `app/src/lib/issuer.ts`, do not use an unsalted document-number hash as a Stellar `manageData` key. Replace the public claim registry with a durable off-chain identity-reservation store. The repository currently has no database integration, so select and document the storage service before implementing it.
2. **Use a keyed duplicate-prevention value off-chain.** A practical design is HMAC-SHA-256 over a canonicalised issuer/document identifier, using a secret held in a KMS or HSM and never exposed to the browser or written to the public ledger. Enforce uniqueness in the private store. Treat the HMAC as pseudonymous personal data while the controller can use the key; define access controls, key management, retention and deletion. A keyed hash is not anonymisation.
3. **Make the reservation flow recoverable.** Use an idempotent state machine such as `pending → issued`, with a unique constraint and a recovery process for failures between the off-chain reservation and the Stellar transaction. The current design performs the public claim write before inserting the credential leaf; replacing that write needs to preserve duplicate protection without leaving stale or conflicting reservations.
4. **Clear the browser credential after successful registration.** In `app/src/app/verify/page.tsx`, remove the wallet's `dvdnd.credential.*` localStorage record after the registration transaction is confirmed. Remove the Didit session identifier as soon as it is no longer needed. Do not clear the credential before a failed registration can be retried.
5. **Minimise registration-event disclosures.** Review `Registered` in `contracts/contracts/gate/src/lib.rs`. In particular, assess whether the event needs to publish both investor address and nullifier together. Remove or minimise event fields where protocol functionality permits, while recognising that changing an event alone does not remove all information from public transaction history or contract state.
6. **Do not claim the existing Poseidon leaf meets EDPB paragraph 53.** Obtain an independent cryptographic assessment of the commitment construction, its hiding properties and the consequences of witness deletion. If the required properties cannot be demonstrated, redesign the credential mechanism before production rather than relying on a GDPR-anonymity claim.
7. **Treat Didit erasure as a provider workflow, not a UI boolean.** In `app/src/lib/didit.ts` and the deletion route, distinguish an accepted request from completed purge. Where Didit supplies a status or confirmation mechanism, record the result and keep an auditable completion reference. Do not treat an HTTP 404 as proof that every in-scope store has completed purge.
8. **Verify the actual Didit account settings and agreement.** Confirm the signed Business Terms/DPA, controller and processor roles, model-training opt-out state, fraud-network participation, data-retention setting, biometric-template policy, sub-processors and transfer safeguards.
9. **Resolve the 1 January 2027 contract restriction.** Obtain written confirmation from Didit or a reseller agreement if the investor-verification service is being made available through dvdnd to issuer businesses.
10. **Obtain a written AML/ECSPR/MiFID perimeter opinion.** Have counsel assess the exact profit-right terms, transferability, placing activity and investor order flow against ECSPR and MiFID II. Separately assess whether any activity qualifies as an AMLR crowdfunding intermediary, CASP, investment firm or other obliged-entity category.
11. **Map every USDC provider and flow.** Identify each issuer, anchor, CASP, payment provider, smart-contract operator and party acting on behalf of a client. Determine which transfers are within TFR scope and who must collect, verify, transmit and retain the required information.
12. **Adopt a record-retention schedule before production.** If dvdnd or an issuer is obliged under applicable AML law, retain only the required CDD and transaction evidence off-chain for the applicable period, with restricted access, a retrieval process and a deletion schedule. Do not assume that all Didit material must be retained or that deleting the Didit session satisfies statutory recordkeeping.

## Questions for counsel

1. Which legal entity is the controller for onboarding, residence verification, credential issuance, investor eligibility and duplicate prevention? Are the issuer companies, platform operator or foundation separate or joint controllers for any of those purposes?
2. Where is each controller and processor established, where are the affected investors located, and does GDPR Article 3(1) or 3(2) apply to each processing activity?
3. Does the configured Didit face-match/liveness workflow process Article 9 biometric data for uniquely identifying investors? What separate Article 6 lawful basis and Article 9(2) condition applies to each controller?
4. Does the document identifier, public claim key, leaf, nullifier, wallet address or event data remain personal data for the issuer, the platform operator, Didit, validators or other reasonably likely recipients, assessed separately?
5. Does the proposed HMAC-based off-chain duplicate registry satisfy data minimisation and security requirements? What retention period is lawful, and when should the HMAC key or record be deleted?
6. Does the current Poseidon leaf satisfy any defensible cryptographic-commitment argument under EDPB paragraph 53? What evidence would be needed to show that the scheme is perfectly hiding and that the witness is deleted?
7. What changes to the public `CredentialAdded` and `Registered` events are needed to reduce linkability without undermining eligibility, nullifier enforcement or auditability?
8. Which Didit legal entity and signed version of the Business Terms, DPA, Order Form and workflow configuration apply to dvdnd? What data, biometric signals and subprocessors are involved?
9. Is model training opted out for the actual organisation? Has the organisation joined the Didit fraud network? What network-check records remain after privacy erasure, and what lawful basis and notice cover them?
10. Does dvdnd's profit-participation instrument qualify as a transferable security under MiFID II? Does the platform perform the ECSPR activities of placing and reception/transmission of client orders, and what is the consequence if the activity is performed without authorisation?
11. Does dvdnd fall within AMLR Article 3(3)(h) as a crowdfunding service provider or crowdfunding intermediary from 10 July 2027? In particular, do the instrument's actual economic and legal terms fit the intermediary definition's loan-or-donation requirement?
12. Which entity, if any, provides a MiCA crypto-asset service or a transfer service on behalf of clients? For each investor funding, escrow release, dividend and withdrawal flow, is a CASP involved so that TFR applies, or is the transfer genuinely person-to-person without a CASP?
13. Which entity must retain CDD evidence and transaction records under current national AML law, AMLR Article 77 from 10 July 2027, or TFR Article 26? What exact records, start dates, retention periods and deletion controls apply?

---

**Research limitation:** This note analyses the repository implementation and EU-level framework as at 18 December 2026. It does not determine the issuer's national law, the actual Didit account configuration or signed contract, the classification of the profit-participation right, or the legal perimeter of the platform's USDC services. Those are explicit questions for qualified counsel, not assumptions.
