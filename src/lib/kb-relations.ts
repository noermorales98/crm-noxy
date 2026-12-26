/** Quién de fuera pasaría a ver el documento, si el servidor pide confirmarlo antes de relacionarlo. */
export function relationAudience(status: number, body: unknown): string | null {
  const audience = status === 409 && body && typeof body === "object" ? (body as { audience?: unknown }).audience : null;
  return typeof audience === "string" && audience ? audience : null;
}

/** La pregunta antes de enseñar fuera un documento o una carpeta. */
export const publicLinkQuestion = (audience: string) => ({
  title: "Quedará a la vista",
  description: `${audience} podrá abrirlo. Si es una carpeta, también lo que tiene dentro.`,
  confirmText: "Relacionar",
  variant: "warning" as const,
});

/** Display name for relation chips (strips legacy email suffix on contacts). */
export function displayRelationLabel(entityType: string, entityLabel: string): string {
  if (entityType === "CONTACT") {
    return entityLabel.replace(/\s*\([^)]*\)\s*$/, "").trim();
  }
  return entityLabel;
}
