import { createHmac, timingSafeEqual } from "node:crypto";
// @ts-expect-error Node runner requires an explicit extension.
import { tokenKey } from "./token-vault.ts";

// Estado firmado del flujo OAuth: HMAC-SHA256 con TOKEN_ENC_KEY, vence a los 10 min y va atado al nonce de la cookie.
export type StatePayload = { orgId: string; userId: string; clientId: string };

export const STATE_TTL_MS = 10 * 60 * 1000;
const FUTURE_SKEW_MS = 60 * 1000;

function sign(body: string): Buffer {
  return createHmac("sha256", tokenKey()).update(`noxy.social.state.v1.${body}`).digest();
}

export function signState(p: StatePayload, nonce: string, now: Date): string {
  const body = Buffer.from(
    JSON.stringify({ orgId: p.orgId, userId: p.userId, clientId: p.clientId, nonce, iat: now.getTime() }),
  ).toString("base64url");
  return `${body}.${sign(body).toString("base64url")}`;
}

export function verifyState(state: string, cookieNonce: string, now: Date): StatePayload | null {
  try {
    const parts = state.split(".");
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const [body, sig] = parts;
    const given = Buffer.from(sig, "base64url");
    const expected = sign(body);
    if (given.toString("base64url") !== sig || given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Record<string, unknown>;
    const { orgId, userId, clientId, nonce, iat } = data;
    if (![orgId, userId, clientId, nonce].every((v) => typeof v === "string") || typeof iat !== "number") return null;
    if (!cookieNonce || nonce !== cookieNonce) return null;
    const age = now.getTime() - iat;
    if (age > STATE_TTL_MS || age < -FUTURE_SKEW_MS) return null;
    return { orgId: orgId as string, userId: userId as string, clientId: clientId as string };
  } catch (e) {
    if (e instanceof Error && e.message.includes("TOKEN_ENC_KEY")) throw e;
    return null;
  }
}
