// Modelo de IA elegido para el asistente. Se guarda en el navegador y se elige en «Ajustes del asistente»;
// el chat abierto se entera por un evento para no tener que recargar.
export const ASSISTANT_MODEL_KEY = "assistant-model";
export const ASSISTANT_MODEL_EVENT = "noxy:assistant-model";

export function readAssistantModel(fallback: string): string {
  if (typeof window === "undefined") return fallback;
  try { return localStorage.getItem(ASSISTANT_MODEL_KEY) ?? fallback; } catch { return fallback; }
}

export function writeAssistantModel(id: string): void {
  try { localStorage.setItem(ASSISTANT_MODEL_KEY, id); } catch {}
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<string>(ASSISTANT_MODEL_EVENT, { detail: id }));
}
