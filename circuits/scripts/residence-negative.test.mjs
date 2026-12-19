import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { after, before } from "node:test";
import { Keypair } from "@stellar/stellar-sdk";
import * as snarkjs from "snarkjs";
import { IncrementalTree, addressHash, credentialLeaf } from "./lib.mjs";
import { proveResidence } from "./prove.mjs";

const NOW = 1761400000n;
const EXPIRY = NOW + 365n * 24n * 3600n;
const SCOPE = 1n;
const ADDRESS = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 7)).publicKey();
let validInput;

before(async () => {
  validInput = await validCredential();
});

after(async () => {
  const curve = globalThis.curve_bn128;
  if (curve?.terminate) await curve.terminate();
});

async function validCredential() {
  const credential = {
    country: 276n,
    expiry: EXPIRY,
    secret: 0x1234567890abcdef1234567890abcdef1234567890abcdefn,
  };
  const tree = await IncrementalTree.create();
  tree.insert(await credentialLeaf(250n, EXPIRY, 111n));
  tree.insert(await credentialLeaf(392n, EXPIRY, 222n));
  const index = tree.insert(
    await credentialLeaf(credential.country, credential.expiry, credential.secret),
  );
  return {
    ...credential,
    ...tree.path(index),
    root: tree.root(),
    now: NOW,
    scope: SCOPE,
    address: ADDRESS,
  };
}

async function assertConstraintFailure(input, constraint) {
  await assert.rejects(proveResidence(input), constraint);
}

test("a valid proof verifies only for the original investor address", async () => {
  const result = await proveResidence(validInput);
  const vk = JSON.parse(
    readFileSync(new URL("../build/verification_key.json", import.meta.url), "utf8"),
  );
  assert.equal(await snarkjs.groth16.verify(vk, result.publicSignals, result.proof), true);

  const otherAddress = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 8)).publicKey();
  const signals = [...result.publicSignals];
  assert.equal(signals[3], String(await addressHash(ADDRESS)));
  signals[3] = String(await addressHash(otherAddress));
  assert.equal(await snarkjs.groth16.verify(vk, signals, result.proof), false);
});

test("US country code 840 fails the circuit constraint", async () => {
  const secret = 999n;
  const tree = await IncrementalTree.create();
  tree.insert(await credentialLeaf(840n, EXPIRY, secret));

  const input = {
    country: 840n,
    expiry: EXPIRY,
    secret,
    ...tree.path(0),
    root: tree.root(),
    now: NOW,
    scope: SCOPE,
    address: ADDRESS,
  };
  await assertConstraintFailure(input, /template NotEqualConst_\d+ line: 25\b/);
});

test("a tampered Merkle sibling fails the root constraint", async () => {
  const input = {
    ...validInput,
    path_elements: [...validInput.path_elements],
    path_indices: [...validInput.path_indices],
  };
  input.path_elements[0] = (BigInt(input.path_elements[0]) + 1n).toString();

  await assertConstraintFailure(input, /template Residence_\d+ line: 87\b/);
});

test("a flipped Merkle path index fails the root constraint", async () => {
  const path_indices = [...validInput.path_indices];
  path_indices[0] = path_indices[0] === "0" ? "1" : "0";
  const input = { ...validInput, path_indices };
  await assertConstraintFailure(input, /template Residence_\d+ line: 87\b/);
});

test("a root outside the credential tree fails the root constraint", async () => {
  const input = { ...validInput };
  input.root = 12345n;

  await assertConstraintFailure(input, /template Residence_\d+ line: 87\b/);
});

test("an expired credential fails the expiry constraint", async () => {
  const expiry = NOW - 1n;
  const secret = 5n;
  const tree = await IncrementalTree.create();
  tree.insert(await credentialLeaf(276n, expiry, secret));

  const input = {
    country: 276n,
    expiry,
    secret,
    ...tree.path(0),
    root: tree.root(),
    now: NOW,
    scope: SCOPE,
    address: ADDRESS,
  };
  await assertConstraintFailure(input, /template Residence_\d+ line: 105\b/);
});
