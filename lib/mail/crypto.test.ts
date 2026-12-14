import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decryptSecret, encryptSecret } from "./crypto";

const KEY = Buffer.alloc(32, 7).toString("base64");

describe("mailbox encryption", () => {
  it("round-trips a token with a 32-byte key", () => {
    const token = "ya29.secret-access-token";
    const stored = encryptSecret(token, KEY);

    assert.equal(stored.includes(token), false);
    assert.equal(decryptSecret(stored, KEY), token);
  });

  it("uses a fresh IV so two encryptions differ", () => {
    assert.notEqual(encryptSecret("same", KEY), encryptSecret("same", KEY));
  });

  it("rejects a different key and a tampered payload", () => {
    const stored = encryptSecret("refresh-token", KEY);
    const other = Buffer.alloc(32, 9).toString("base64");

    assert.throws(() => decryptSecret(stored, other));

    const bytes = Buffer.from(stored, "base64");
    bytes[bytes.length - 1] ^= 0xff;
    assert.throws(() => decryptSecret(bytes.toString("base64"), KEY));
  });

  it("derives a key from a passphrase", () => {
    const stored = encryptSecret("app-password", "phrase-longue-pour-le-coffre");

    assert.equal(decryptSecret(stored, "phrase-longue-pour-le-coffre"), "app-password");
    assert.throws(() => decryptSecret(stored, "autre-phrase"));
  });

  it("does not echo the secret when the payload is garbage", () => {
    assert.throws(() => decryptSecret("@@@", KEY), (error: unknown) => {
      assert.equal(error instanceof Error, true);
      assert.equal((error as Error).message.includes("@@@"), false);
      assert.equal((error as Error).message.includes(KEY), false);
      return true;
    });
  });
});
