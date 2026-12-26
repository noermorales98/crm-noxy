"use client";

import { useId, useRef, useState, type ClipboardEvent, type FormEvent } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete02Icon, PlusSignIcon } from "@hugeicons/core-free-icons";
import { KbDialog } from "@/src/components/kb/KbDialog";
import { KbVisualFigure } from "@/src/components/kb/KbVisualFigure";
import { Button, Segmented } from "@/src/components/ui";
import type { KbMarkdownThemeTokens } from "@/src/lib/kb-markdown-themes";
import type { KbSheetController } from "@/src/lib/kb-sheet";
import { chartProblems, KB_CHART_TYPES, KB_MAX_ARROWS, KB_MAX_STEPS, kbMaxRows, newKbDiagram, pasteChartRows, type KbArrow, type KbChart, type KbChartType, type KbDiagram, type KbStepShape, type KbVisual } from "@/src/lib/kb-visual";

const LABEL = "mb-1 block text-sm font-medium";
const FIELD = "crm-input w-full";

/** Lo que hay elegido al abrir, y cómo dejarlo puesto. */
function useVisual<T extends KbVisual>(sheet: KbSheetController, kind: T["kind"], blank: () => T) {
  const [current] = useState(() => {
    const { visual } = sheet.getSnapshot().active;
    return visual?.visual.kind === kind ? visual : null;
  });
  const [draft, setDraft] = useState<T>(() => (current ? (current.visual as T) : blank()));
  return { editing: current !== null, draft, setDraft, save: (visual: T) => sheet.saveVisual(visual) };
}

function Remove({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="flex size-11 shrink-0 items-center justify-center rounded-control text-text-secondary outline-none hover:bg-nav-hover hover:text-danger focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-40 lg:size-10">
      <HugeiconsIcon icon={Delete02Icon} size={16} aria-hidden="true" />
    </button>
  );
}
const Add = ({ children, ...props }: { children: string; onClick: () => void; disabled?: boolean }) => (
  <Button variant="secondary" {...props}><HugeiconsIcon icon={PlusSignIcon} size={15} aria-hidden="true" />{children}</Button>
);
const Preview = ({ visual, theme }: { visual: KbVisual; theme: KbMarkdownThemeTokens }) => (
  <div className="kb-visual-preview" style={{ background: theme.bg, color: theme.text }}><KbVisualFigure visual={visual} theme={theme} /></div>
);

const blankChart = (): KbChart => ({ kind: "chart", type: "barras", title: "", head: ["Nombre", "Valor"], rows: Array.from({ length: 3 }, () => ({ label: "", value: "" })) });

export function KbChartDialog({ sheet, theme }: { sheet: KbSheetController; theme: KbMarkdownThemeTokens }) {
  const id = useId();
  const { editing, draft, setDraft, save } = useVisual<KbChart>(sheet, "chart", blankChart);
  const [tried, setTried] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  // Una fila vacía es un renglón sin usar, no un error.
  const used = draft.rows.map((row, i) => ({ ...row, i })).filter(({ label, value }) => label.trim() || value.trim());
  const chart = { ...draft, rows: used.map(({ label, value }) => ({ label, value })) };
  const { cells, whole } = chartProblems(chart);
  const problems = new Map(cells.map(({ row, field, message }) => [`${used[row].i} ${field}`, message]));
  // Lo que falta se dice al guardar; un dato que no vale, en cuanto se escribe.
  const problem = (row: number, field: "label" | "value") => {
    const message = problems.get(`${row} ${field}`);
    return message && (tried || !message.startsWith("Falta")) ? message : null;
  };
  const max = kbMaxRows(draft.type);
  const setRow = (at: number, change: Partial<KbChart["rows"][number]>) => setDraft({ ...draft, rows: draft.rows.map((row, i) => (i === at ? { ...row, ...change } : row)) });
  const paste = (event: ClipboardEvent, at: number, field: "label" | "value") => {
    const rows = pasteChartRows(draft.rows, event.clipboardData.getData("text/plain"), at, field);
    if (!rows) return;
    event.preventDefault();
    setDraft({ ...draft, rows });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (cells.length || whole) return requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    save(chart);
  };

  return (
    <KbDialog open onClose={sheet.closeDialog} title={editing ? "Editar gráfico" : "Poner un gráfico"} className="sm:max-w-xl" footer={<Button type="submit" form={id}>{editing ? "Guardar" : "Poner gráfico"}</Button>}>
      <form ref={form} id={id} onSubmit={submit} className="space-y-5" noValidate>
        <Segmented label="Tipo de gráfico" value={draft.type} onChange={(type) => setDraft({ ...draft, type: type as KbChartType })} options={Object.entries(KB_CHART_TYPES).map(([value, label]) => ({ value, label }))} />
        <div>
          <label htmlFor={`${id}-title`} className={LABEL}>Título (opcional)</label>
          <input id={`${id}-title`} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} autoComplete="off" className={FIELD} />
        </div>
        <div>
          <p className="mb-2 text-sm text-text-secondary">Escribe los datos o pégalos desde Excel o Google Sheets.</p>
          <table className="w-full border-separate border-spacing-x-0 border-spacing-y-1.5">
            <thead className="sr-only"><tr><th scope="col">Nombre</th><th scope="col">Número</th><th scope="col">Quitar</th></tr></thead>
            <tbody>
              {draft.rows.map((row, i) => (
                <tr key={i} className="align-top">
                  {(["label", "value"] as const).map((field) => {
                    const message = problem(i, field);
                    return (
                      <td key={field} className={field === "label" ? "pr-2" : "w-[38%]"}>
                        <input
                          value={row[field]}
                          onChange={(event) => setRow(i, { [field]: event.target.value })}
                          onPaste={(event) => paste(event, i, field)}
                          aria-label={`${field === "label" ? "Nombre" : "Número"} ${i + 1}`}
                          placeholder={i === 0 ? (field === "label" ? "Instagram" : "46") : undefined}
                          inputMode={field === "value" ? "decimal" : undefined}
                          autoComplete="off"
                          aria-invalid={message !== null}
                          aria-describedby={message ? `${id}-${i}-${field}` : undefined}
                          className={`${FIELD} ${field === "value" ? "text-right tabular-nums" : ""} ${message ? "border-danger!" : ""}`}
                        />
                        {message && <p id={`${id}-${i}-${field}`} className="mt-1 text-sm text-danger">{message}</p>}
                      </td>
                    );
                  })}
                  <td className="w-11 pl-1"><Remove label={`Quitar el dato ${i + 1}`} disabled={draft.rows.length === 1} onClick={() => setDraft({ ...draft, rows: draft.rows.filter((_, at) => at !== i) })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-1.5"><Add disabled={draft.rows.length >= max} onClick={() => setDraft({ ...draft, rows: [...draft.rows, { label: "", value: "" }] })}>Añadir dato</Add></div>
          {whole && (tried || used.length > 0) && <p role="alert" className="mt-2 text-sm text-danger">{whole}</p>}
        </div>
      </form>
      {used.length > 0 && !cells.length && !whole && <Preview visual={chart} theme={theme} />}
    </KbDialog>
  );
}

const SHAPES: Record<KbStepShape, string> = { paso: "Paso", decision: "Decisión", extremo: "Inicio o fin" };

export function KbDiagramDialog({ sheet, theme }: { sheet: KbSheetController; theme: KbMarkdownThemeTokens }) {
  const id = useId();
  const { editing, draft, setDraft, save } = useVisual<KbDiagram>(sheet, "diagram", newKbDiagram);
  const [tried, setTried] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const { steps, arrows } = draft;
  const nameOf = (step: KbDiagram["steps"][number]) => step.text.trim() || `Paso ${steps.indexOf(step) + 1}`;
  const full = arrows.length >= KB_MAX_ARROWS;
  const ready = steps.every((step) => step.text.trim());

  const setStep = (stepId: string, change: Partial<KbDiagram["steps"][number]>) => setDraft({ ...draft, steps: steps.map((step) => (step.id === stepId ? { ...step, ...change } : step)) });
  const setArrow = (at: number, change: Partial<KbArrow>) => setDraft({ ...draft, arrows: arrows.map((arrow, i) => (i === at ? { ...arrow, ...change } : arrow)) });
  const addStep = () => {
    let n = steps.length + 1;
    while (steps.some((step) => step.id === `n${n}`)) n++;
    // Cada paso nuevo sale del último: lo normal es una cadena.
    setDraft({ ...draft, steps: [...steps, { id: `n${n}`, text: "", shape: "paso" }], arrows: full ? arrows : [...arrows, { from: steps.at(-1)!.id, to: `n${n}`, label: "" }] });
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>(`[data-step="n${n}"]`)?.focus());
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (!ready) return requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    save(draft);
  };

  return (
    <KbDialog open onClose={sheet.closeDialog} title={editing ? "Editar diagrama" : "Poner un diagrama"} description="Escribe los pasos y elige a cuál va cada flecha." className="sm:max-w-xl" footer={<Button type="submit" form={id}>{editing ? "Guardar" : "Poner diagrama"}</Button>}>
      <form ref={form} id={id} onSubmit={submit} noValidate>
        <ol className="m-0 list-none space-y-4 p-0">
          {steps.map((step, i) => {
            const bad = tried && !step.text.trim();
            const targets = steps.filter((other) => other.id !== step.id);
            const own = arrows.map((arrow, at) => ({ ...arrow, at })).filter((arrow) => arrow.from === step.id);
            const free = targets.find((other) => !own.some((arrow) => arrow.to === other.id));
            return (
              <li key={step.id} className="border-b border-line pb-4">
                <div className="flex gap-2">
                  <div className="min-w-0 flex-1">
                    <input data-step={step.id} value={step.text} onChange={(event) => setStep(step.id, { text: event.target.value })} aria-label={`Texto del paso ${i + 1}`} placeholder={`Paso ${i + 1}`} autoComplete="off" aria-invalid={bad} aria-describedby={bad ? `${id}-${step.id}` : undefined} className={`${FIELD} ${bad ? "border-danger!" : ""}`} />
                    {bad && <p id={`${id}-${step.id}`} className="mt-1 text-sm text-danger">Falta el texto</p>}
                  </div>
                  <select value={step.shape} onChange={(event) => setStep(step.id, { shape: event.target.value as KbStepShape })} aria-label={`Forma del paso ${i + 1}`} className="crm-input w-auto! shrink-0">
                    {Object.entries(SHAPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                  <Remove label={`Quitar el paso ${i + 1}`} disabled={steps.length === 1} onClick={() => setDraft({ ...draft, steps: targets, arrows: arrows.filter(({ from, to }) => from !== step.id && to !== step.id) })} />
                </div>
                {own.map(({ at, to, label }) => (
                  <div key={at} className="mt-2 flex items-center gap-2 pl-4">
                    <span aria-hidden="true" className="text-text-secondary">→</span>
                    <select value={to} onChange={(event) => setArrow(at, { to: event.target.value })} aria-label={`Flecha del paso ${i + 1}: a dónde va`} className="crm-input min-w-0 flex-1">
                      {targets.map((other) => <option key={other.id} value={other.id}>{nameOf(other)}</option>)}
                    </select>
                    <input value={label} onChange={(event) => setArrow(at, { label: event.target.value })} aria-label={`Texto de la flecha a ${nameOf(steps.find((other) => other.id === to)!)}`} placeholder="Texto, p. ej. Sí" autoComplete="off" className="crm-input min-w-0 flex-1" />
                    <Remove label={`Quitar la flecha a ${nameOf(steps.find((other) => other.id === to)!)}`} onClick={() => setDraft({ ...draft, arrows: arrows.filter((_, other) => other !== at) })} />
                  </div>
                ))}
                {free && !full && <div className="mt-2 pl-4"><Button variant="ghost" size="sm" onClick={() => setDraft({ ...draft, arrows: [...arrows, { from: step.id, to: free.id, label: "" }] })}>Añadir flecha</Button></div>}
              </li>
            );
          })}
        </ol>
        <div className="mt-4"><Add disabled={steps.length >= KB_MAX_STEPS} onClick={addStep}>Añadir paso</Add></div>
      </form>
      {steps.some((step) => step.text.trim()) && <Preview visual={{ ...draft, steps: steps.map((step) => ({ ...step, text: nameOf(step) })) }} theme={theme} />}
    </KbDialog>
  );
}
