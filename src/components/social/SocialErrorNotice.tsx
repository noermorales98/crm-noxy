"use client";

import { useState } from "react";
import { helpFor } from "@/src/lib/social/error-help";
import { api, type UiError } from "./social-api";

/** Error con su causa y los pasos para arreglarlo, y un botón que pide una explicación a la IA. */
export function SocialErrorNotice({ error }: { error: UiError }) {
  const help = helpFor(error);
  const [ai, setAi] = useState<{ state: "idle" | "loading" | "done" | "fail"; text: string }>({ state: "idle", text: "" });

  async function explain() {
    setAi({ state: "loading", text: "" });
    const r = await api<{ text?: string }>("/api/social/explain", {
      method: "POST",
      body: JSON.stringify({ context: error.context, status: error.status, code: error.code, missing: error.missing, detail: error.detail?.slice(0, 300) }),
    });
    if (r.ok && r.data.text) setAi({ state: "done", text: r.data.text });
    else setAi({ state: "fail", text: "La IA no está disponible ahora. Usa los pasos de arriba." });
  }

  return (
    <div role="alert" className="rounded-control border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-text-primary">
      <p className="font-semibold text-danger">{error.context}: {help.title}</p>
      <p className="mt-1 text-text-secondary-strong">{help.cause}</p>
      {error.detail && error.detail !== help.cause && <p className="mt-1 text-text-secondary-strong">{error.detail}</p>}
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        {help.steps.map((s) => <li key={s}>{s}</li>)}
      </ol>
      <div className="mt-3 flex flex-wrap items-start gap-3">
        <button type="button" onClick={() => void explain()} disabled={ai.state === "loading"} className="inline-flex min-h-11 lg:min-h-10 items-center justify-center rounded-control border border-danger bg-transparent px-3 text-sm font-medium text-danger outline-none transition-colors hover:bg-danger/10 focus-visible:ring-2 focus-visible:ring-danger disabled:opacity-50">
          {ai.state === "loading" ? "Pensando…" : "Explicación con IA"}
        </button>
      </div>
      {ai.state !== "idle" && ai.state !== "loading" && (
        <p role="status" className={`mt-3 whitespace-pre-line rounded-control bg-surface-elevated px-3 py-2 ${ai.state === "fail" ? "text-text-secondary-strong" : "text-text-primary"}`}>{ai.text}</p>
      )}
    </div>
  );
}
