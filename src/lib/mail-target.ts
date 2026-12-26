// A qué servidor se manda una contraseña de correo guardada. Sin esto, quien puede editar la empresa podría poner su
// propio servidor, dejar la contraseña vacía y recibir la guardada. Función pura: la usan las rutas y la ventana.

export type MailTarget = { host?: unknown; port?: unknown; user?: unknown; secure?: unknown };

const DEFAULT_PORT = { smtp: 465, imap: 993 };

export const PASSWORD_AGAIN = "Cambiaste el servidor, el puerto, el usuario o la conexión segura. Escribe la contraseña otra vez.";

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** ¿Es la misma cuenta en el mismo servidor? Solo entonces sirve la contraseña guardada. */
export function sameMailTarget(kind: "smtp" | "imap", saved: MailTarget, next: MailTarget): boolean {
  const port = (value: unknown) => (value ? parseInt(String(value), 10) : DEFAULT_PORT[kind]);
  // Sin recortar ni igualar mayúsculas: corregir un espacio también es un cambio, y tiene que guardarse.
  return (
    text(saved.host) !== "" &&
    saved.host === next.host &&
    port(saved.port) === port(next.port) &&
    (saved.user || "") === (next.user || "") &&
    (saved.secure ?? true) === (next.secure ?? true)
  );
}

/**
 * Qué hacer con la contraseña al guardar:
 * - `replace`: llega una nueva, se cambia todo.
 * - `keep`: misma cuenta y sin contraseña; no se reescribe el servidor, así nadie lo cambia por medio.
 * - `clear`: se quita el servidor, o no había contraseña; no queda ninguna guardada.
 * - `ask`: cambió el servidor y hay una guardada; hay que escribirla otra vez.
 */
export function passwordChange(
  kind: "smtp" | "imap",
  saved: MailTarget & { hasPassword: boolean },
  next: MailTarget & { password?: unknown },
): "replace" | "keep" | "clear" | "ask" {
  if (!text(next.host)) return "clear";
  if (next.password) return "replace";
  if (sameMailTarget(kind, saved, next)) return "keep";
  return saved.hasPassword ? "ask" : "clear";
}
