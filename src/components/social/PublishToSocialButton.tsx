"use client";

import { useState } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { SentIcon } from "@hugeicons/core-free-icons";
import { kindForPiece } from "@/src/lib/social/ui-rules";
import { SocialComposer } from "./SocialComposer";
import { SocialErrorNotice } from "./SocialErrorNotice";
import { api, toUiError, type SocialAccount, type UiError } from "./social-api";

type Props = {
  clientId: string;
  /** La pieza del calendario: su texto precarga la ventana y la publicación queda vinculada a ella. */
  item: { id: string; caption: string | null; type: string };
  /** Al terminar (publicada, programada o en proceso): el calendario se vuelve a leer para mostrar «subido». */
  onPublished?: () => void;
};

/** «Publicar en redes» dentro de la ventana de una pieza. Solo existe en el CRM; la vista pública del cliente no la lleva. */
export function PublishToSocialButton({ clientId, item, onPublished }: Props) {
  const [accounts, setAccounts] = useState<SocialAccount[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<UiError | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    setMessage(null);
    const r = await api<{ accounts?: SocialAccount[] }>(`/api/social/accounts?clientId=${encodeURIComponent(clientId)}`);
    setBusy(false);
    if (!r.ok) return setError(toUiError("No se pudieron leer las cuentas", r));
    setAccounts(r.data.accounts ?? []);
    setOpen(true);
  }

  const usable = (accounts ?? []).filter((a) => a.status === "CONNECTED");
  const none = accounts !== null && usable.length === 0;

  return (
    <>
      <button type="button" onClick={() => void start()} disabled={busy} className="flex items-center gap-1.5 rounded-lg bg-[#3545D6] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#2c3bb8] disabled:opacity-50">
        <HugeiconsIcon icon={SentIcon} size={14} color="white" aria-hidden="true" />
        {busy ? "Abriendo…" : "Publicar en redes"}
      </button>
      {message && <p role="status" className="w-full text-xs text-success">{message}</p>}
      {none && open && (
        <p role="alert" className="w-full text-xs text-text-secondary-strong">
          Este cliente no tiene cuentas con acceso vigente. <Link href={`/contenido/social?cliente=${encodeURIComponent(clientId)}`} className="font-medium text-action-ink underline">Conéctalas en Social Hub</Link>.
        </p>
      )}
      {error && <div className="w-full"><SocialErrorNotice error={error} /></div>}
      {open && accounts && usable.length > 0 && (
        <SocialComposer
          clientId={clientId}
          accounts={accounts}
          initial={{ text: item.caption ?? "", contentItemId: item.id, kind: kindForPiece(item.type) }}
          onClose={() => setOpen(false)}
          onDone={(m) => { setOpen(false); setMessage(m); onPublished?.(); }}
        />
      )}
    </>
  );
}
