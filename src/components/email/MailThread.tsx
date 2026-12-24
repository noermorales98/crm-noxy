"use client";

import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { rowDate } from "@/src/lib/email-compose";
import { sanitizeEmail, type EmailSummary } from "./types";

export type ThreadEmail = Pick<EmailSummary, "id" | "type" | "fromName" | "fromAddress" | "isRead" | "isArchived" | "isSpam" | "receivedAt" | "snippet">;

/** Lo ya hablado sobre este asunto, también lo que enviaste. Si no hay nada más, o falla, no ocupa sitio. */
export function MailThread({ emailId, onOpen }: { emailId: string; onOpen: (email: ThreadEmail) => void }) {
  const [emails, setEmails] = useState<ThreadEmail[]>([]);
  useEffect(() => {
    let alive = true;
    fetch(`/api/emails/${encodeURIComponent(emailId)}/thread`)
      .then((res) => (res.ok ? res.json() : { emails: [] }))
      .then((data) => {
        if (alive) setEmails(data.emails ?? []);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [emailId]);
  if (emails.length === 0) return null;

  return (
    <details className="group shrink-0 rounded-surface border border-line bg-surface-elevated">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-surface px-4 text-sm font-medium text-text-primary hover:bg-nav-hover lg:min-h-10 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">{emails.length === 1 ? "1 correo más en esta conversación" : `${emails.length} correos más en esta conversación`}</span>
        <HugeiconsIcon icon={ArrowDown01Icon} size={14} aria-hidden="true" className="shrink-0 text-text-secondary transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <ul className="max-h-72 overflow-y-auto border-t border-line">
        {emails.map((email) => (
          <li key={email.id} className="border-b border-line last:border-b-0">
            <button type="button" onClick={() => onOpen(email)} className="block min-h-11 w-full px-4 py-2 text-left hover:bg-nav-hover focus-visible:-outline-offset-2!">
              <span className="flex items-baseline justify-between gap-2">
                <span className={`min-w-0 truncate text-sm text-text-primary ${email.type === "RECEIVED" && !email.isRead ? "font-semibold" : ""}`}>
                  {email.type === "SENT" ? "Tú" : email.fromName || sanitizeEmail(email.fromAddress)}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-text-secondary">{rowDate(email.receivedAt)}</span>
              </span>
              {email.snippet && <span className="block truncate text-xs text-text-secondary">{email.snippet}</span>}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
