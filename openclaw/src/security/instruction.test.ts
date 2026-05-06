import { describe, expect, it } from "vitest";
import {
  buildSignedInstructionSignature,
  verifySignedInstruction,
  verifySignedInstructionSignature,
  HMAC_TIMESTAMP_SKEW_MS,
} from "./instruction.js";

describe("signed instruction helpers", () => {
  const secret = "test-shared-secret";
  const nonce = "connect-nonce-123";
  const payload = "connect-payload";
  const timestamp = Date.now();

  it("builds a valid HMAC-SHA256 signature", () => {
    const signature = buildSignedInstructionSignature({
      secret,
      nonce,
      timestamp,
      payload,
    });

    expect(signature).toMatch(/^[0-9a-f]{64}$/);
  });

  it("verifies the correct signature", () => {
    const signature = buildSignedInstructionSignature({
      secret,
      nonce,
      timestamp,
      payload,
    });

    expect(
      verifySignedInstructionSignature({
        secret,
        nonce,
        timestamp,
        payload,
        signature,
      }),
    ).toBe(true);
  });

  it("rejects invalid signatures", () => {
    const signature = buildSignedInstructionSignature({
      secret,
      nonce,
      timestamp,
      payload,
    });

    expect(
      verifySignedInstructionSignature({
        secret,
        nonce,
        timestamp,
        payload,
        signature: signature.slice(0, -1) + "0",
      }),
    ).toBe(false);
  });

  it("rejects expired timestamps", () => {
    const signature = buildSignedInstructionSignature({
      secret,
      nonce,
      timestamp: timestamp - HMAC_TIMESTAMP_SKEW_MS - 1,
      payload,
    });

    expect(
      verifySignedInstruction({
        secret,
        nonce,
        timestamp: timestamp - HMAC_TIMESTAMP_SKEW_MS - 1,
        payload,
        signature,
        nowMs: timestamp,
      }),
    ).toBe(false);
  });

  it("rejects signatures with malformed hex", () => {
    expect(
      verifySignedInstruction({
        secret,
        nonce,
        timestamp,
        payload,
        signature: "zzzz",
        nowMs: timestamp,
      }),
    ).toBe(false);
  });
});
