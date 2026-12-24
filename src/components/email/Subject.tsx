import { HugeiconsIcon } from "@hugeicons/react";
import { Forward01Icon, MailReplyIcon } from "@hugeicons/core-free-icons";
import { subjectParts } from "@/src/lib/email-compose";

/** Asunto sin «Re: Rv: Re:»: un icono dice si es respuesta o reenvío. */
export function Subject({ value }: { value: string }) {
  const { text, kind } = subjectParts(value);
  return (
    <>
      {kind && (
        <>
          <HugeiconsIcon icon={kind === "reply" ? MailReplyIcon : Forward01Icon} size={14} aria-hidden="true" className="mr-1.5 inline-block align-[-2px] text-text-secondary" />
          <span className="sr-only">{kind === "reply" ? "Respuesta: " : "Reenviado: "}</span>
        </>
      )}
      {text || "(sin asunto)"}
    </>
  );
}
