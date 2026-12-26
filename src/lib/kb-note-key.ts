import { createHmac, timingSafeEqual } from "node:crypto";
import { appSecretKey } from "./secret-box.ts";

/** Quien escribe una nota desde un enlace recibe esta llave, y solo con ella la cambia o la borra: el nombre lo ve cualquiera. */
export const kbNoteKey = (id: string) => createHmac("sha256", appSecretKey()).update(`kb-note:${id}`).digest("base64url");

export function isKbNoteKey(id: string, key: unknown): boolean {
  if (typeof key !== "string") return false;
  const [given, right] = [Buffer.from(key), Buffer.from(kbNoteKey(id))];
  return given.length === right.length && timingSafeEqual(given, right);
}
