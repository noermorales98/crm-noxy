"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { Dialog } from "@/src/components/ui";
import { getModelGroups, type AiModel } from "@/src/lib/ai-models";
import styles from "../assistant-chat.module.css";

type Account = { id: string; label: string; provider: "openrouter" | "nvidia" };
type ListedModel = { id: string; name: string; group: string; provider: "openrouter" | "nvidia"; configured?: boolean; description?: string; tags?: string[] };

/** Repetir la respuesta con otro modelo. Se abre al instante con los modelos conocidos y se completa al llegar los demás. */
export default function RetryDialog({ currentModelId, answeredBy, onPick, onClose }: { currentModelId?: string; answeredBy?: string; onPick: (modelId: string, accountId?: string) => void; onClose: () => void }) {
  const [groups, setGroups] = useState(() => getModelGroups());
  // Cuentas guardadas para repetir con una en concreto; vacío = automática.
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const get = <T,>(url: string): Promise<T | null> => fetch(url, { cache: "no-store", signal: controller.signal }).then((r) => (r.ok ? (r.json() as Promise<T>) : null)).catch(() => null);
    void Promise.all([
      get<ListedModel[]>("/api/ai/models"),
      get<{ providers?: { provider: Account["provider"]; accounts: { id: string; label: string; enabled: boolean }[] }[] }>("/api/settings/ai-accounts"),
    ]).then(([list, saved]) => {
      if (controller.signal.aborted) return;
      const byGroup = new Map<string, AiModel[]>();
      for (const m of list ?? []) {
        if (m.configured === false) continue;
        byGroup.set(m.group, [...(byGroup.get(m.group) ?? []), { id: m.id, name: m.name, provider: m.provider, group: m.group, description: m.description ?? "", tags: m.tags ?? [] }]);
      }
      if (byGroup.size) setGroups([...byGroup].map(([group, models]) => ({ group, models })));
      setAccounts((saved?.providers ?? []).flatMap((p) => p.accounts.filter((a) => a.enabled).map((a) => ({ id: a.id, label: a.label, provider: p.provider }))));
      setLoading(false);
    });
    return () => controller.abort();
  }, []);

  const pick = (model: AiModel) => {
    // La cuenta elegida solo vale para el proveedor al que pertenece; con otro modelo se usa el orden automático.
    const chosen = accounts.find((a) => a.id === accountId);
    onPick(model.id, chosen && chosen.provider === model.provider ? chosen.id : undefined);
  };

  return (
    <Dialog title="Repetir con otro modelo" onClose={onClose}>
      {answeredBy && <p className="mb-4 text-sm text-text-secondary-strong">Esta respuesta la escribió {answeredBy}.</p>}
      {accounts.length > 0 && (
        <div className="mb-4">
          <label className="mb-1 block text-xs font-semibold text-text-secondary-strong" htmlFor="retry-account">Cuenta</label>
          <select id="retry-account" value={accountId} onChange={(e) => setAccountId(e.target.value)} className="min-h-11 w-full rounded-control border border-line bg-surface-elevated px-3 text-base text-text-primary lg:min-h-10 lg:text-sm">
            <option value="">Automática</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.provider === "nvidia" ? "NVIDIA" : "OpenRouter"} · {a.label}</option>
            ))}
          </select>
        </div>
      )}
      {groups.map(({ group, models }) => (
        <section key={group} aria-label={group} className="mb-3">
          <h3 className="px-3 pb-1 text-xs font-semibold text-text-secondary-strong">{group}</h3>
          <ul>
            {models.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => pick(m)} aria-current={m.id === currentModelId || undefined} className={`${styles.retryOption} flex w-full items-center gap-2 rounded-control px-3 py-2 text-left transition-colors hover:bg-nav-hover ${m.id === currentModelId ? "bg-nav-active font-semibold" : ""}`}>
                  <span className="min-w-0 flex-1 break-words">{m.name}</span>
                  {m.id === currentModelId && <Check size={16} aria-hidden="true" className="shrink-0" />}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p role="status" className="min-h-5 text-xs text-text-secondary-strong">{loading ? "Buscando más modelos…" : ""}</p>
    </Dialog>
  );
}
