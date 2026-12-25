# Wallet QA matrix

Issue: [#15](https://github.com/forever8896/dvdnd/issues/15)

**Status: partial QA report.** Public navigation and wallet-picker checks were
performed on 2026-12-25. No external wallet connected or signed a transaction in
this run. Investment, vault claim, unlock and trading results are still untested;
this report does not establish compatibility for any of the three wallets.

## Test environment and evidence

- Target: `https://dvdnd.app` (redirected to `https://www.dvdnd.app`).
- The live sign-in page explicitly instructs wallets to use **Testnet**. No wallet
  network was independently verified because no wallet connection was completed.
- Chromium `160.0.8195.19`, Windows, fresh isolated headless browser pages with no
  installed wallet extensions or existing wallet session.
- Desktop viewport: **1440 × 1000**. Narrow viewport: **390 × 844**, using the same
  desktop browser. This is a viewport check, **not** a physical mobile-device or
  mobile-wallet/deep-link test.
- Final picker observations: **2026-12-25 13:39 UTC**. The deployed commit is not
  exposed in these observations; local source reference was
  `f15cdd14cc11d75bc99eb521b6f69368727497f4`.
- No private key was entered, demo wallet created, account connection approved,
  transaction signed/submitted, or real funds used.

| Public check | Desktop | Narrow viewport | Observed evidence |
| --- | --- | --- | --- |
| Open the site | Works | Works | HTTP 308 to `www`, then HTTP 200 |
| Open Wallet while signed out | Works | Works | `/wallet` shows “Sign in to see your wallet” |
| Follow Sign in | Works | Works | `/signin` offers investor/company wallet connection and explicitly says Testnet |
| Open investor wallet picker | Works | Works | “Connect Wallet” opens and lists xBull, Freighter and LOBSTR |
| Freighter availability in this browser | Not installed | Not installed | Its picker entry says “Install” |
| LOBSTR availability in this browser | Not installed | Not installed | Its picker entry says “Install” |
| xBull picker entry | Listed | Listed | Entry is present without an “Install” label; authentication was not attempted |
| Browser console/page errors during the final checks | None observed | None observed | Error-level console and uncaught page-error listeners recorded no messages |

“Listed” only means the picker renders the choice. It is not a successful wallet
connection. Missing extensions in this clean browser are an environment
prerequisite, not a reproduced wallet or application bug.

### Screenshots

The screenshots show the public picker, without any account or secret data.
The list scrolls; the text observations above include LOBSTR farther down it.

[Desktop picker, 1440 × 1000](wallets/2026-12-25-picker-1440.png)

![Desktop external-wallet picker](wallets/2026-12-25-picker-1440.png)

[Narrow picker, 390 × 844 viewport](wallets/2026-12-25-picker-390.png)

![Narrow external-wallet picker](wallets/2026-12-25-picker-390.png)

## Wallet × operation matrix

- **Works** requires completing the operation in that named wallet and checking
  its on-chain/application result.
- **Broken** requires a reproduced failure with expected/observed behavior,
  screenshot, relevant console error and a linked bug.
- **Blocked** means the required wallet/session/device was unavailable; it is
  neither a pass nor a failure. Following operations were not attempted.

| Wallet | Platform | Connect | Invest | Claim into vault | Unlock | Place trade | Cancel trade | Prerequisite |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| xBull | Desktop | Blocked | Blocked | Blocked | Blocked | Blocked | Blocked | An interactive xBull testnet wallet session and user approval |
| Freighter | Desktop | Blocked | Blocked | Blocked | Blocked | Blocked | Blocked | Install/configure Freighter for testnet and approve connection |
| LOBSTR | Desktop | Blocked | Blocked | Blocked | Blocked | Blocked | Blocked | Install/configure the intended LOBSTR connector and approve connection |
| xBull | Physical mobile | Blocked | Blocked | Blocked | Blocked | Blocked | Blocked | A supported mobile wallet/device; not available in this run |
| Freighter | Physical mobile | Blocked | Blocked | Blocked | Blocked | Blocked | Blocked | Confirm supported mobile route/version, then test on that device |
| LOBSTR | Physical mobile | Blocked | Blocked | Blocked | Blocked | Blocked | Blocked | A supported mobile wallet/device and connector; not available in this run |

Mobile support is deliberately not inferred from the narrow viewport. Record
unsupported combinations as **Not applicable** only after confirming the wallet's
actual platform/connector support.

## Completing a wallet row

For each wallet/platform, record wallet version, OS/browser, UTC time, confirmed
network, test account public address (only if suitable for public test evidence),
raise ID and transaction hashes. Never include seed phrases, secret keys, tokens,
or personal identity-verification documents in screenshots or logs.

1. **Connect:** open `/signin`, choose the investor's “Connect a Stellar wallet”,
   select the named wallet and approve in that wallet. Verify the displayed
   account and Testnet. Declining should not create a connected session.
2. **Invest:** use a funded, eligible test account and an open test raise. Record
   the amount and wallet approval; verify confirmed escrow/position and tx hash.
3. **Claim into vault:** use a successfully closed raise with an unclaimed
   allocation. Approve the claim and verify the resulting vault position.
4. **Unlock:** use a position whose lock-up has actually expired. Verify tokens
   leave the vault and become available after approval; record the tx hash.
5. **Place trade:** use an authorized, unlocked test token balance. Approve an
   order and verify its offer ID appears in the order book/account offers.
6. **Cancel trade:** cancel that offer, approve in the same wallet and verify the
   offer no longer exists. Record the cancellation tx hash.

For each reproducible break, first check existing issues, then file a separate
`bug` with wallet/platform versions, exact steps, expected/observed result,
redacted screenshot/console output, transaction reference if one exists, and a
link back to this matrix. No bug was filed for this run: the observed public
checks succeeded, and absent wallet sessions are not product failures.

## What is needed next

- Testnet-ready sessions for the three named wallets, with interactive connection
  and signing approvals, plus supported physical mobile devices.
- Funded/eligible test accounts and fixtures covering an open raise, successful
  closed raise/unclaimed allocation, matured vault lock and tradable token.
- A follow-up run replacing the blocked cells with actual wallet results and
  linking any reproduced failures. Issue #15 remains incomplete until then.
