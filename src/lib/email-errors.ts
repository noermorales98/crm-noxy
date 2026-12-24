// Fallos del servidor de correo → qué pasó y qué hacer, en palabras para la persona.

export function mailErrorMessage(error: unknown): string {
  const e = (error ?? {}) as { code?: string; responseCode?: number; message?: string };
  const code = e.code ?? "";
  const message = e.message ?? "";
  if (code === "EAUTH" || e.responseCode === 535 || /invalid login|authentication/i.test(message)) {
    return "El servidor rechazó el usuario o la contraseña. Revisa la configuración de la cuenta.";
  }
  if (["ECONNECTION", "ETIMEDOUT", "ECONNREFUSED", "ENOTFOUND", "EDNS", "ESOCKET", "ECONNRESET"].includes(code)) {
    return "El servidor de correo no responde. Revisa el servidor, el puerto y la conexión segura de la cuenta.";
  }
  if (code === "EENVELOPE" || e.responseCode === 550 || e.responseCode === 553) {
    return "El servidor no aceptó una de las direcciones. Revisa «Para» y «CC».";
  }
  if (code === "EMESSAGE" || e.responseCode === 552) return "El servidor rechazó el mensaje, quizá por su tamaño. Prueba con menos adjuntos.";
  return "No se pudo completar el envío. Vuelve a intentarlo en un momento.";
}
