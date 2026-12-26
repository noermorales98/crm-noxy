"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, Cancel01Icon, Megaphone01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/src/components/ui";
import FormError from "@/src/components/vault/FormError";
import { useToast } from "@/src/context/ToastContext";
import { input as inputCls } from "@/src/lib/crm-ui";
import type { Prefill } from "@/src/lib/spotlight";
import { NOTICE_MESSAGE_MAX, NOTICE_TITLE_MAX, deliberateSend, type NoticeAudience } from "@/src/lib/team-notice";
import { plural, vaultRequest } from "@/src/lib/vault-ui";

/** `unsure`: hubo un fallo al enviar y puede que el aviso sí saliera. */
export type NoticeState = "empty" | "written" | "sending" | "unsure";
type Audience = NoticeAudience & { sender: string };
const LABEL = "text-sm font-semibold text-text-primary";
const NAMES = 6;

/**
 * Aviso al equipo en dos pasos: escribir y revisar. En la revisión se ve a quién llega y cómo queda, y el foco cae en
 * «Editar»: un Intro de más vuelve atrás, nunca envía.
 */
export default function NoticeForm({ prefill, onBack, onSent, onState }: { prefill: Prefill; onBack: () => void; onSent: () => void; onState: (state: NoticeState) => void }) {
  const id = useId();
  const { addToast } = useToast();
  const [title, setTitle] = useState(prefill.title?.slice(0, NOTICE_TITLE_MAX) ?? "");
  const [message, setMessage] = useState("");
  const [page, setPage] = useState(prefill.page ?? null);
  const [audience, setAudience] = useState<Audience | null>(null);
  const [loadError, setLoadError] = useState("");
  const [titleError, setTitleError] = useState("");
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [sending, setSending] = useState(false);
  // Un id por aviso: repetir el envío tras un corte no lo duplica.
  const [noticeId, setNoticeId] = useState(() => crypto.randomUUID());
  const [unsure, setUnsure] = useState(false);
  const shownAt = useRef(0);
  const titleRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    setLoadError("");
    const result = await vaultRequest<Audience>("cargar el equipo", "/api/notifications/team");
    if (result.ok) setAudience(result.data);
    else setLoadError(result.error);
  }, []);
  useEffect(() => {
    queueMicrotask(() => void load());
  }, [load]);
  useEffect(() => {
    if (reviewing) shownAt.current = performance.now();
    (reviewing ? editRef.current : titleRef.current)?.focus();
  }, [reviewing]);
  useEffect(() => onState(sending ? "sending" : unsure ? "unsure" : title.trim() || message.trim() ? "written" : "empty"), [title, message, sending, unsure, onState]);

  function review(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      setTitleError("Escribe qué quieres avisar.");
      titleRef.current?.focus();
      return;
    }
    if (audience) {
      setError("");
      setReviewing(true);
    }
  }

  async function send() {
    if (sending || !audience) return;
    setSending(true);
    setError("");
    const result = await vaultRequest<{ sent: number }>("enviar el aviso", "/api/notifications/team", "POST", {
      id: noticeId,
      title: title.trim(),
      message: message.trim(),
      link: page?.href ?? null,
      organizationId: audience.organizationId,
      audience: audience.people.length,
    });
    setSending(false);
    if (result.ok) {
      addToast(`Aviso enviado a ${plural(result.data.sent, "persona", "personas")}.`, "success");
      return onSent();
    }
    setError(result.error);
    setUnsure(result.status === 0 || result.status >= 500);
    // Cambió la cuenta o el equipo: hay que volver a ver a quién llega antes de confirmar.
    if (result.status === 409) {
      // Con este id ya no se puede enviar: o se usó o no vale. El siguiente intento es otro aviso.
      setNoticeId(crypto.randomUUID());
      setReviewing(false);
      setAudience(null);
      void load();
    }
  }

  const people = audience?.people ?? [];
  const names = people.length > NAMES ? `${people.slice(0, NAMES).join(", ")} y ${people.length - NAMES} más` : people.join(", ");
  const to = audience && (
    <div className="text-sm">
      <p className="font-semibold text-text-primary">Le llega a todo el equipo de {audience.organization}: {plural(people.length, "persona", "personas")}</p>
      <p className="mt-0.5 break-words text-text-secondary">{names}</p>
    </div>
  );

  if (reviewing && audience)
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
          <h2 className="text-base font-semibold text-text-primary">Revisa antes de enviar</h2>
          <div className="mt-3">{to}</div>
          <p className="mt-4 text-sm text-text-secondary">Así lo verán en la campana:</p>
          <div className="mt-2 flex items-start gap-3 rounded-surface border border-line px-4 py-3">
            <HugeiconsIcon icon={Megaphone01Icon} size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-text-secondary" />
            <div className="min-w-0 text-sm">
              <p className="break-words font-semibold text-text-primary">{title.trim()}</p>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-text-secondary">De {audience.sender}{message.trim() ? `: ${message.trim()}` : ""}</p>
              {page && <p className="mt-1 break-words text-text-secondary">Al tocarlo abre «{page.label}»</p>}
            </div>
          </div>
          <div className="mt-3"><FormError>{error}</FormError></div>
        </div>
        <div className="flex shrink-0 justify-end gap-2 border-t border-line px-4 py-3">
          <Button ref={editRef} variant="outline" disabled={sending} onClick={() => setReviewing(false)}>Editar</Button>
          <Button loading={sending} onClick={(event) => deliberateSend(shownAt.current, performance.now(), event.detail) && void send()}>{sending ? "Enviando…" : `Enviar a ${plural(people.length, "persona", "personas")}`}</Button>
        </div>
      </div>
    );

  return (
    <form onSubmit={review} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4">
        <div className="flex items-center gap-1">
          <button type="button" onClick={onBack} aria-label="Volver a buscar" className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-control text-text-secondary hover:bg-nav-hover hover:text-text-primary lg:size-10">
            <HugeiconsIcon icon={ArrowLeft01Icon} size={18} aria-hidden="true" />
          </button>
          <h2 className="text-base font-semibold text-text-primary">Avisar al equipo</h2>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-title`} className={LABEL}>Aviso</label>
          <input
            ref={titleRef}
            id={`${id}-title`}
            value={title}
            maxLength={NOTICE_TITLE_MAX}
            autoComplete="off"
            enterKeyHint="next"
            placeholder="Ej. Mañana cerramos a las 3"
            onChange={(event) => {
              setTitle(event.target.value);
              setTitleError("");
            }}
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? `${id}-title-error` : undefined}
            className={inputCls}
          />
          {titleError && <p id={`${id}-title-error`} role="alert" className="text-sm text-danger">{titleError}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-message`} className={LABEL}>Detalle (opcional)</label>
          <textarea id={`${id}-message`} rows={2} value={message} maxLength={NOTICE_MESSAGE_MAX} onChange={(event) => setMessage(event.target.value)} className={inputCls} />
        </div>
        {page && (
          <div className="flex items-center gap-2 text-sm text-text-secondary">
            <span className="min-w-0 flex-1 break-words">Al tocarlo abre «{page.label}»</span>
            <button type="button" onClick={() => setPage(null)} aria-label={`Quitar el enlace a ${page.label}`} className="flex size-11 shrink-0 items-center justify-center rounded-control hover:bg-nav-hover hover:text-text-primary lg:size-10">
              <HugeiconsIcon icon={Cancel01Icon} size={16} aria-hidden="true" />
            </button>
          </div>
        )}
        {to}
        {!audience && !loadError && <p role="status" className="text-sm text-text-secondary">Cargando el equipo…</p>}
        {loadError && (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-danger">
            <span>{loadError}</span>
            <Button variant="outline" size="sm" onClick={() => void load()}>Reintentar</Button>
          </div>
        )}
        <FormError>{error}</FormError>
      </div>
      <div className="flex shrink-0 justify-end gap-2 border-t border-line px-4 py-3">
        <Button variant="ghost" onClick={onBack}>Cancelar</Button>
        <Button type="submit" disabled={!audience}>Revisar aviso</Button>
      </div>
    </form>
  );
}
