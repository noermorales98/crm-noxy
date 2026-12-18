import { isAgentId, type AgentId } from "./ai-agents";

/**
 * El agente de un chat guardado, como lo recordó el navegador al crearlo (ver ChatView). Lo leen el chat y el
 * historial del sidebar, para que los dos muestren la misma figura. Sin agente, el chat es del asistente general.
 */
export function storedChatAgent(conversationId: string): AgentId | null {
  try {
    const v = localStorage.getItem(`assistant-agent-${conversationId}`);
    return isAgentId(v) ? v : null;
  } catch {
    return null;
  }
}
