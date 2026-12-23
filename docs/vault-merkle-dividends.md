# Per-holder net dividends from a Merkle root (issue #75)

Testnet prototype, not deployed. The code is in `contracts/contracts/vault/src/merkle.rs`, behind the `merkle` Cargo feature. A default build of the vault is unchanged.

## Problem

`distribute` splits one USDC amount evenly per eligible token, so every holder gets the same net amount per token. That is wrong as soon as two holders of one raise are taxed differently, such as individuals at 12.8% and companies at 25% on French dividends paid abroad ([tax research](../research_notes/cross-border-distribution-tax.md)).

| | Uniform accumulator (today) | Merkle root per period (this prototype) |
| --- | --- | --- |
| Net amount per token | The same for everyone | Set per holder |
| Who works out the amounts | The contract | The company, off-chain |
| Cost of a payout | Constant | Constant on-chain, plus building the tree off-chain |
| Cost of a claim | Constant, covers all past periods at once | Constant, one claim per period |
| Holder needs | A signature | A signature, their leaf and its proof |
| Rounding | At realistic supplies, up to one stroop per holder and period stays in the vault | None in the contract: amounts are exact |
| Unclaimed USDC | Stays claimable | Stays claimable, or returns to the payer after an agreed date |
| Trust | The split is enforced on-chain | The company has to get the leaves right. Holders can check theirs |

**Decision:** add the Merkle path beside the accumulator. Raises where every holder has the same rate should keep using `distribute`, which needs no off-chain data.

## How a payout works

1. Holders `lock` and `unlock` as they do now. `start_period` begins the first period, and the next one if everyone has left in between.
2. `close_period(token, from, raise_id)` ends the running period without paying it. Pending tokens become active, as they do in `distribute`.
3. Off-chain, the company works out how many tokens each holder had earning at that moment: replay `Locked` (which says from which period the tokens earn) and `Unlocked` (which takes pending tokens first), and count periods with `PeriodStarted`, `PeriodClosed` and `Distributed`, up to the event that ended this one (`PeriodClosed` or `Distributed`). The result must add up to `eligible_tokens` in that event. From it come gross, tax and net per holder, and the tree.
4. `commit_root(token, from, raise_id, period, root, total_net, reclaim_after)` stores the root and moves exactly `total_net` USDC into the vault. It also updates the pool's `total_distributed` and `last_distribution`, which the app shows. The app counts expected dividend dates from `last_distribution`, so committing late moves them, just as a late `distribute` does.
5. The company sends each holder their leaf and proof. The holder calls `claim_net(token, leaf, proof)`.
6. If `reclaim_after` was set, the payer can call `reclaim(token, period)` from then on to take back what is left. Claims stay open until that call.

## Leaf and proof

The leaf is `(period, holder, gross_amount, tax_withheld, net_amount)`, with amounts in USDC units. `claim_net` requires `gross_amount = tax_withheld + net_amount`, a positive net amount and no negative tax.

- Leaf hash: `sha256(0x00 || XDR(vault) || XDR(token) || XDR(leaf))`. `vault` is the vault's own address and `token` the share token's. The leaf is a contract struct, i.e. a map with symbol keys. All three are `ScVal`s.
- Node hash: `sha256(0x01 || smaller child || larger child)`. Proofs need no left/right flags, and the prefixes keep leaves and nodes apart.
- The tree always has 16 levels, like the credential tree in `gate`. Unused leaves are 32 zero bytes. That is room for 65,536 holders, and `offering` admits at most 2,000.
- The vault and token are hashed but aren't fields of the leaf, because `claim_net` already knows both. They keep a proof from working anywhere else: if a root is committed for the wrong token, or a testnet root on mainnet, nobody can claim from it. A contract's address differs between networks.

SHA-256 rather than Poseidon: nothing here is proven in a circuit, and an address isn't a field element, so a Poseidon leaf would first have to encode it (`gate` uses SHA-256 for that).

The same leaf hash in JavaScript. A test in the vault pins its output.

```js
import { Address, nativeToScVal } from "@stellar/stellar-sdk";
import { createHash } from "node:crypto";

const sha256 = (...parts) => createHash("sha256").update(Buffer.concat(parts)).digest();
const type = {
  period: ["symbol", "u32"],
  holder: ["symbol", "address"],
  gross_amount: ["symbol", "i128"],
  tax_withheld: ["symbol", "i128"],
  net_amount: ["symbol", "i128"],
};
const leafHash = (vault, token, { period, holder, gross_amount, tax_withheld, net_amount }) =>
  sha256(
    Buffer.from([0]),
    new Address(vault).toScVal().toXdr(),
    new Address(token).toScVal().toXdr(),
    nativeToScVal(
      { period, holder: new Address(holder), gross_amount, tax_withheld, net_amount },
      { type },
    ).toXdr(),
  );
const nodeHash = (a, b) => sha256(Buffer.from([1]), ...[a, b].sort(Buffer.compare));
```

## Lock-ups and double claims

- The amounts are for whoever was earning when the period ended. Unlocking afterwards loses nothing, and locking afterwards gains nothing.
- A claim is recorded under (token, period, holder), not in the holder's position. Unlocking and locking again doesn't reopen it.
- The record is a persistent entry. If its TTL runs out it is archived and has to be restored. It never reads as "not claimed". A temporary entry would.
- A holder has one leaf per period. If the tree lists someone twice, only one of the leaves can be paid.

A claim reads and writes the same entries and hashes the same amount of data whatever the number of holders. A test compares trees of 2 and 2,000 holders. In a separate manual run against the release wasm, a claim took about 1.24 million instructions for both.

## Who can do what

The vault has no admin and doesn't need one for this. It asks the token for its SAC admin, which is `offering`, and reads the raise there.

| Call | Allowed for |
| --- | --- |
| `close_period`, `commit_root` | The raise's company or its current compliance account. The caller pays the deposit |
| `claim_net` | The holder named in the leaf |
| `reclaim` | The account that paid the deposit, and only to itself |

Nobody can replace a root, pause claims, or take a deposit back early. `reclaim_after` is optional, is fixed at commit and must be at least 90 days away. The 90 days are a placeholder: how long unclaimed dividends stay owed is a question for counsel.

## Limits

- **The contract can't check the leaves.** It doesn't know who was earning or at what tax rate, and it can't see whether the leaves add up to the deposit. If they add up to more, a claim larger than what is left fails with `Underfunded`. Each root pays only from its own deposit, so other periods, other tokens and `claim` are never affected.
- **The company can close a period without paying.** Pending tokens then start earning although nothing was paid, which `distribute` never allows. Holders have to trust the company and its compliance account with that.
- **A wrong root is final.** With a `reclaim_after` the unclaimed part comes back. Without one it stays in the vault for good. The company's tool should check every proof before committing.
- **Only the original payer can reclaim.** `reclaim` checks the account that paid the deposit, even if the raise's compliance account has changed since. If that account's key is lost, the unclaimed USDC can't be taken back.
- **[#45](https://github.com/forever8896/dvdnd/issues/45) is still open.** Anyone can end a period early with a 1-stroop `distribute`. `commit_root` accepts any period that has ended, so the company can still pay the holders of the period that was cut short instead of the next one. It has to notice, and choose the right period.
- **One period can be paid both ways.** `commit_root` doesn't refuse a period that `distribute` already paid. The company has to avoid paying twice.
- **Claims reveal tax rates.** The leaf is a public argument of `claim_net` and shows gross and tax for an address, which hints at whether it is a person or a company and where it is resident. Leaving them out wouldn't hide the rate, because the payout and the locked tokens are public too. Decide before mainnet whether that is acceptable.
- **It doesn't help everywhere.** In Germany, individuals and holders below 10% get no relief at source, so the full tax is withheld from them either way.
- **It needs a new deployment.** Contracts here can't be upgraded in place, and `offering` authorizes only the vault it was created with to hold share tokens. Using this means a new vault and a new `offering`. Existing raises stay where they are.

## Build and test

From `contracts/`:

```sh
cargo test -p vault
CARGO_TARGET_DIR=target/merkle stellar contract build --package vault --features merkle
```

The separate target directory keeps this build from replacing the default `vault.wasm`. CI runs the tests but doesn't build the wasm with the feature on.
