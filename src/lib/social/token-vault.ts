// @ts-expect-error Node runner requires an explicit extension.
import { decryptSecret, encryptSecret } from "../secret-box.ts";

// Cifrado de tokens de redes sociales (AES-256-GCM sobre secret-box) con TOKEN_ENC_KEY.
// No cae en AUTH_SECRET: rotar la sesión no debe invalidar los tokens, y viceversa.
const MIN_KEY_LENGTH = 32;

export function tokenKey(): string {
  const key = process.env.TOKEN_ENC_KEY ?? "";
  if (key.length < MIN_KEY_LENGTH) {
    throw new Error(`TOKEN_ENC_KEY no está configurada o es demasiado corta (mínimo ${MIN_KEY_LENGTH} caracteres).`);
  }
  if (key === (process.env.AUTH_SECRET ?? "")) {
    throw new Error("TOKEN_ENC_KEY no puede ser igual a AUTH_SECRET: usa un valor distinto para cifrar tokens.");
  }
  return key;
}

export function sealToken(plain: string): string {
  return encryptSecret(plain, tokenKey());
}

/** Token original, o `null` si la caja está dañada o la clave no corresponde. */
export function openToken(box: string): string | null {
  return decryptSecret(box, tokenKey());
}
