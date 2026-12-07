// Guarda de red (fase 0 multi-red): envuelve al proveedor de publicación en UN solo punto. Para una red no encendida no se
// llama al proveedor interno (ni se envía token a ninguna API) y el destino falla de forma permanente con un mensaje claro.
// @ts-expect-error Node runner requires an explicit extension.
import { isEnabled } from "./networks.ts";
import type { PublisherDeps } from "./publisher";

type Provider = PublisherDeps["provider"];

const REASON = "Red no disponible: no se publica en esta red.";
const denied = { reason: REASON, retriable: false, outcomeUnknown: false, reconnect: false } as const;

export function withNetworkGuard(inner: Provider): Provider {
  return {
    publishStep: (t, m) => (isEnabled(t.network) ? inner.publishStep(t, m) : Promise.resolve({ ok: false, ...denied })),
    start: (t, spec) => (isEnabled(t.network) ? inner.start(t, spec) : Promise.resolve({ state: "FAILED", ...denied })),
    check: (t, containerId) => (isEnabled(t.network) ? inner.check(t, containerId) : Promise.resolve({ state: "FAILED", ...denied })),
    finish: (t, containerId) => (isEnabled(t.network) ? inner.finish(t, containerId) : Promise.resolve({ ok: false, ...denied })),
    remove: (t, externalPostId) => (isEnabled(t.network) ? inner.remove(t, externalPostId) : Promise.resolve({ ok: false, reason: REASON, retriable: false, reconnect: false })),
  };
}
