import { createHmac, timingSafeEqual } from "node:crypto";

export const HMAC_TIMESTAMP_SKEW_MS = 30_000;
export const HMAC_TIMESTAMP_FUTURE_SKEW_MS = 5_000;

export type SignedInstructionPayload = string;

export type SignedInstructionSignatureInput = {
  secret: string;
  nonce: string;
  timestamp: number;
  payload: SignedInstructionPayload;
};

function parseHexString(value: string): Buffer | null {
  if (!/^[0-9a-fA-F]+$/.test(value) || value.length % 2 !== 0) {
    return null;
  }
  return Buffer.from(value, "hex");
}

export function buildSignedInstructionSignature(params: SignedInstructionSignatureInput): string {
  const { secret, nonce, timestamp, payload } = params;
  if (!secret || typeof secret !== "string") {
    throw new Error("Signed instruction secret must be a non-empty string");
  }
  const hmac = createHmac("sha256", secret);
  hmac.update(nonce);
  hmac.update(":");
  hmac.update(String(timestamp));
  hmac.update(":");
  hmac.update(payload);
  return hmac.digest("hex");
}

export function verifySignedInstructionSignature(params: SignedInstructionSignatureInput & {
  signature: string;
}): boolean {
  const { signature, ...input } = params;
  const expected = buildSignedInstructionSignature(input);
  const actual = parseHexString(signature);
  const expectedBytes = parseHexString(expected);
  if (!actual || !expectedBytes) {
    return false;
  }
  if (actual.length !== expectedBytes.length) {
    return false;
  }
  return timingSafeEqual(actual, expectedBytes);
}

export function verifySignedInstruction(params: {
  secret: string;
  nonce: string;
  timestamp: number;
  payload: SignedInstructionPayload;
  signature: string;
  nowMs?: number;
  windowMs?: number;
}): boolean {
  const nowMs = params.nowMs ?? Date.now();
  const windowMs = params.windowMs ?? HMAC_TIMESTAMP_SKEW_MS;
  if (typeof params.timestamp !== "number" || Number.isNaN(params.timestamp)) {
    return false;
  }
  if (params.timestamp < nowMs - windowMs || params.timestamp > nowMs + HMAC_TIMESTAMP_FUTURE_SKEW_MS) {
    return false;
  }
  return verifySignedInstructionSignature({
    secret: params.secret,
    nonce: params.nonce,
    timestamp: params.timestamp,
    payload: params.payload,
    signature: params.signature,
  });
}
