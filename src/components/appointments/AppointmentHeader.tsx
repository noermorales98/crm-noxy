"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  AiIdeaIcon,
  AiMagicIcon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  Copy01Icon,
  Notion01Icon,
  NoteAddIcon,
  ReloadIcon,
  Unlink01Icon,
} from "@hugeicons/core-free-icons";
import { useAiPageContext } from "@/src/components/ai/AskAiButton";
import { buttonClass } from "@/src/components/ui";
import { useToast } from "@/src/context/ToastContext";
import { useAi } from "@/src/hooks/useAi";
import { suggestedQuestions } from "@/src/lib/ai-ask";
import { DEFAULT_MODEL_TARGET, readSuggestionModel, storeSuggestionModel, type SuggestionModelOption } from "@/src/lib/suggestion-model";
import { onAppointmentBusy, onLinkedGranola, requestAppointmentAction, type AppointmentAction, type LinkedGranola } from "@/src/lib/appointment-actions";

// Los disparadores de menú usan la gramática única de botón del CRM (DESIGN.md › Buttons). «Más»: contorno blanco.
const SECONDARY = buttonClass({ variant: "outline" });
const PRIMARY = buttonClass({ variant: "primary" });
const ITEM = "flex w-full min-h-11 items-start gap-3 px-3 py-2.5 text-left outline-none transition-colors hover:bg-nav-hover focus-visible:bg-nav-hover disabled:opacity-50 lg:min-h-0!";

/** Acción de la cita para «Más» (editar, cambiar estado, eliminar). `danger` la pinta en rojo. */
export type AppointmentMenuAction = { key: string; icon: typeof NoteAddIcon; title: string; hint?: string; danger?: boolean; onSelect: () => void };

type Props = {
  appointmentId: string;
  title: string;
  /** Acciones sobre la cita misma; van primero en «Más», bajo «Cita». */
  appointmentActions?: AppointmentMenuAction[];
  /** Contenedor de la página: cabecera y cuerpo comparten columna (mismos bordes izquierdo y derecho). */
  container: string;
};

/** Menú desplegable: se cierra al hacer clic fuera, con Escape o al elegir una opción. */
function Menu({ label, trigger, triggerClass = SECONDARY, panelClass = "", title = label, children }: { label: string; trigger: ReactNode; triggerClass?: string; panelClass?: string; title?: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerId = useId();
  const items = () => Array.from(panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []);
  // Al elegir, el foco vuelve al botón antes de que la opción se desmonte: si la opción abre un diálogo,
  // el diálogo lo toma como origen y al cerrarse devuelve el foco aquí, no al inicio de la página.
  const closeAndRefocus = () => {
    document.getElementById(triggerId)?.focus();
    setOpen(false);
  };
  // Al abrir, el foco entra en la primera opción (patrón de menú ARIA).
  useEffect(() => {
    if (open) requestAnimationFrame(() => items()[0]?.focus());
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    // Escape cierra y devuelve el foco al botón: no se pierde en la página.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      document.getElementById(triggerId)?.focus();
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, triggerId]);
  return (
    // En móvil el panel se ancla a la fila de botones (que ocupa el ancho), no al botón: así no se sale por un lado.
    <div ref={ref} className="sm:relative">
      <button id={triggerId} type="button" className={triggerClass} aria-haspopup="menu" aria-expanded={open} aria-label={label} title={title} onClick={() => setOpen((v) => !v)}>
        {trigger}
      </button>
      {open && (
        <div
          ref={panelRef}
          role="menu"
          aria-labelledby={triggerId}
          onKeyDown={(e) => {
            // Flechas, Inicio y Fin recorren las opciones; Tab cierra el menú y sigue el orden normal.
            const list = items();
            const at = list.indexOf(document.activeElement as HTMLElement);
            const go = (i: number) => (e.preventDefault(), list[(i + list.length) % list.length]?.focus());
            if (e.key === "ArrowDown") go(at + 1);
            else if (e.key === "ArrowUp") go(at - 1);
            else if (e.key === "Home") go(0);
            else if (e.key === "End") go(list.length - 1);
            else if (e.key === "Tab") {
              // El foco vuelve al botón antes de cerrar: el Tab sigue desde ahí, no desde el inicio de la página.
              document.getElementById(triggerId)?.focus();
              setOpen(false);
            }
          }}
          className={`crm-floating-menu absolute inset-x-4 top-full z-50 mt-1 max-h-[70vh] sm:left-auto sm:right-0 sm:w-80 overflow-y-auto rounded-surface border border-line bg-surface-elevated py-1 ${panelClass}`}>
          {children(closeAndRefocus)}
        </div>
      )}
    </div>
  );
}

function GroupLabel({ children }: { children: string }) {
  return <p className="px-3 pb-1 pt-2.5 text-xs font-semibold text-text-secondary">{children}</p>;
}

function Item({ icon, title, hint, onClick, disabled, danger }: { icon: typeof NoteAddIcon; title: string; hint?: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" role="menuitem" className={ITEM} onClick={onClick} disabled={disabled}>
      <HugeiconsIcon icon={icon} size={16} aria-hidden="true" className={`mt-0.5 shrink-0 ${danger ? "text-danger" : "text-text-secondary-strong"}`} />
      <span className="min-w-0">
        <span className={`block text-sm font-medium ${danger ? "text-danger" : "text-text-primary"}`}>{title}</span>
        {hint && <span className="mt-0.5 block text-xs leading-snug text-text-secondary">{hint}</span>}
      </span>
    </button>
  );
}

/**
 * «Sugerir pasos» con elección de modelo: la IA lee las notas y propone tareas, citas y contactos. Va en la columna de
 * «Siguientes pasos»; pide la generación a su panel por el bus de acciones.
 */
export function SuggestStepsMenu({ triggerClass, compact = false }: { triggerClass: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  useEffect(() => onAppointmentBusy((action, value) => action === "generate" && setBusy(value)), []);
  // Modelos para «Sugerir pasos». Si el último elegido ya no existe (se ocultó o se retiró), se vuelve al predeterminado.
  const [models, setModels] = useState<SuggestionModelOption[]>([]);
  const [chosen, setChosen] = useState("");
  useEffect(() => {
    let cancelled = false;
    fetch("/api/ai/models")
      .then((res) => (res.ok ? res.json() : []))
      .then((list: SuggestionModelOption[]) => {
        if (cancelled || !Array.isArray(list)) return;
        // Solo los que se pueden usar: los que no tienen clave no se listan.
        const usable = list.filter((m) => m.configured);
        setModels(usable);
        const stored = readSuggestionModel();
        if (stored && !usable.some((m) => m.id === stored)) storeSuggestionModel("");
        setChosen(usable.some((m) => m.id === stored) ? stored : "");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const generateWith = (modelId: string) => {
    setChosen(modelId);
    requestAppointmentAction("generate", modelId || DEFAULT_MODEL_TARGET);
  };
  const groups = Array.from(new Set(models.map((m) => m.group)));
  return (
    <Menu
      label={busy ? "Leyendo las notas…" : compact ? "Volver a sugerir pasos" : "Sugerir pasos"}
      title="La IA lee las notas y propone tareas, citas y contactos. Elige con qué modelo."
      triggerClass={triggerClass}
      panelClass="max-h-[26rem]"
      trigger={
        <>
          {/* Compacto (ya hay pasos): solo texto, para que quepa junto a «Siguientes pasos · N». */}
          {(!compact || busy) && <HugeiconsIcon icon={AiIdeaIcon} size={16} aria-hidden="true" className={busy ? "animate-spin motion-reduce:animate-none" : undefined} />}
          <span className="whitespace-nowrap">{busy ? "Leyendo…" : compact ? "Volver a sugerir" : "Sugerir pasos"}</span>
          <HugeiconsIcon icon={ArrowDown01Icon} size={12} aria-hidden="true" />
        </>
      }
    >
      {(close) => (
        <>
          <GroupLabel>Modelo de IA</GroupLabel>
          <Item
            icon={AiIdeaIcon}
            title={chosen === "" ? "Predeterminado · último usado" : "Predeterminado"}
            hint="El que está en Ajustes › Modelos de IA."
            disabled={busy}
            onClick={() => (close(), generateWith(""))}
          />
          {groups.map((group) => (
            <div key={group}>
              <GroupLabel>{group}</GroupLabel>
              {models
                .filter((m) => m.group === group)
                .map((m) => (
                  <Item
                    key={m.id}
                    icon={AiIdeaIcon}
                    title={`${m.name}${chosen === m.id ? " · último usado" : ""}`}
                    hint={m.tags?.join(" · ")}
                    disabled={busy}
                    onClick={() => (close(), generateWith(m.id))}
                  />
                ))}
            </div>
          ))}
        </>
      )}
    </Menu>
  );
}

/**
 * Cabecera fina de la cita: volver a «Citas agendadas», el título y, a la derecha, «Preguntar a la IA» (la acción
 * principal, con preguntas sugeridas) y «Más» con la cita (editar, estado, eliminar, con lo destructivo al final y en
 * rojo), las notas y copiar el enlace. Los datos de la cita van en su columna, no aquí.
 */
export default function AppointmentHeader({ appointmentId, title, appointmentActions = [], container }: Props) {
  const { addToast } = useToast();
  const { ask, open: openAssistant } = useAi();
  useAiPageContext({ page: "appointment", id: appointmentId, label: title });
  const [busy, setBusy] = useState<Partial<Record<AppointmentAction, boolean>>>({});
  const [linked, setLinked] = useState<LinkedGranola[]>([]);
  useEffect(() => onAppointmentBusy((action, value) => setBusy((b) => ({ ...b, [action]: value }))), []);
  useEffect(() => onLinkedGranola(setLinked), []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      addToast("Enlace copiado.", "success");
    } catch {
      addToast("No se pudo copiar el enlace.", "error");
    }
  };

  return (
    <header className="crm-safe-top shrink-0 border-b border-line bg-surface-elevated">
      {/* relative: en móvil los menús se anclan a toda la fila, no al botón. */}
      {/* En móvil el título va en su propia fila, bajo volver y las acciones, para que no se parta en tres líneas. */}
      <div className={`${container} relative flex flex-wrap items-center gap-x-3 gap-y-1 py-2 sm:flex-nowrap lg:py-2.5`}>
        <Link
          href="/appointments"
          aria-label="Volver a Citas agendadas"
          title="Citas agendadas"
          className="flex size-11 shrink-0 items-center justify-center rounded-control border border-line text-text-secondary-strong outline-none transition-colors hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus lg:size-9"
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} size={16} aria-hidden="true" />
        </Link>
        <h1 className="min-w-0 flex-1 text-lg! font-semibold max-sm:order-last max-sm:basis-full leading-tight tracking-tight text-text-primary">{title}</h1>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <Menu
            label="Preguntar a la IA"
            title="Pregunta a la IA del CRM sobre esta cita, su nota y sus pasos."
            triggerClass={PRIMARY}
            trigger={
              <>
                <HugeiconsIcon icon={AiMagicIcon} size={16} aria-hidden="true" />
                Preguntar a la IA
              </>
            }
          >
            {(close) => (
              <>
                <GroupLabel>Preguntas sugeridas</GroupLabel>
                {suggestedQuestions("appointment").map((q) => (
                  <Item key={q} icon={AiMagicIcon} title={q} onClick={() => (close(), ask(q))} />
                ))}
                <div className="my-1 border-t border-line" />
                <Item icon={AiMagicIcon} title="Escribir mi propia pregunta…" onClick={() => (close(), openAssistant())} />
              </>
            )}
          </Menu>

          <Menu
            label="Más acciones"
            trigger={
              <>
                Más
                <HugeiconsIcon icon={ArrowDown01Icon} size={12} aria-hidden="true" />
              </>
            }
          >
            {(close) => (
              <>
                {appointmentActions.length > 0 && <GroupLabel>Cita</GroupLabel>}
                {appointmentActions.map((action) => (
                  <Item key={action.key} icon={action.icon} title={action.title} hint={action.hint} danger={action.danger} onClick={() => (close(), action.onSelect())} />
                ))}
                <GroupLabel>Notas de la reunión</GroupLabel>
                <Item icon={NoteAddIcon} title="Escribir una nota" hint="Redacta tú la nota en markdown. Queda guardada en esta cita." onClick={() => (close(), requestAppointmentAction("write"))} />
                <Item icon={Notion01Icon} title="Importar de Notion" hint="Trae una página compartida con la integración; importarla otra vez la actualiza." onClick={() => (close(), requestAppointmentAction("notion"))} disabled={Boolean(busy.notion)} />
                <Item icon={ReloadIcon} title={busy.sync ? "Sincronizando Granola…" : "Sincronizar Granola"} hint="Vincula las sesiones nuevas que coincidan con el horario e invitados." onClick={() => (close(), requestAppointmentAction("sync"))} disabled={Boolean(busy.sync)} />
                {linked.map((note) => (
                  <Item
                    key={note.id}
                    icon={Unlink01Icon}
                    title={`Desvincular «${note.title?.trim() || "sesión de Granola"}»`}
                    hint="La nota deja de mostrarse en esta cita y queda como «sin asignar»."
                    onClick={() => (close(), requestAppointmentAction("unlink", note.id))}
                  />
                ))}
                <div className="my-1 border-t border-line" />
                <Item icon={Copy01Icon} title="Copiar enlace de la cita" onClick={() => (close(), void copyLink())} />
              </>
            )}
          </Menu>
        </div>
      </div>
    </header>
  );
}
