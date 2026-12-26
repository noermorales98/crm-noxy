"use client";

import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { Node as PMNode } from "prosemirror-model";
import type { NodeViewConstructor } from "prosemirror-view";
import KbMarkdown, { InlineMdIcon } from "@/src/components/kb/KbMarkdown";
import KbMarkdownHr from "@/src/components/kb/KbMarkdownHr";
import { KbVisualFigure } from "@/src/components/kb/KbVisualFigure";
import { kbImageSrc } from "@/src/lib/kb-image";
import { getHrVariant, type KbMarkdownThemeTokens } from "@/src/lib/kb-markdown-themes";
import { readKbVisual } from "@/src/lib/kb-visual";

type Look = { theme: KbMarkdownThemeTokens; imageBase?: string; rawNote: string; editVisual: (pos: number) => void };

/** Una pieza dibujada con React que se borra o se mueve entera. */
function drawn(tag: "div" | "span", className: string, render: (node: PMNode, getPos: () => number | undefined) => ReactNode): NodeViewConstructor {
  return (node, _view, getPos) => {
    const dom = document.createElement(tag);
    dom.className = className;
    dom.contentEditable = "false";
    const root = createRoot(dom);
    root.render(render(node, getPos));
    return {
      dom,
      ignoreMutation: () => true,
      // Un botón de dentro es del botón, no del texto.
      stopEvent: (event) => (event.target as Element).closest?.("button") != null,
      update: (next) => next.type === node.type && next.eq(node),
      // React no deja desmontar mientras pinta: se hace justo después.
      destroy: () => queueMicrotask(() => root.unmount()),
    };
  };
}

const listItem: NodeViewConstructor = (node, view, getPos) => {
  const dom = document.createElement("li");
  if (node.attrs.checked === null) return { dom, contentDOM: dom, update: (next) => next.type === node.type && next.attrs.checked === null };
  dom.className = "task-list-item";
  const label = document.createElement("label");
  label.className = "kb-check";
  label.contentEditable = "false";
  const box = document.createElement("input");
  box.type = "checkbox";
  const contentDOM = document.createElement("div");
  contentDOM.className = "kb-item";
  label.append(box);
  dom.append(label, contentDOM);
  const paint = (item: PMNode) => {
    box.checked = item.attrs.checked;
    box.setAttribute("aria-label", `Hecho: ${item.firstChild?.textContent || "tarea sin texto"}`);
  };
  paint(node);
  // La casilla se marca sin que el cursor se mueva del texto.
  label.addEventListener("mousedown", (event) => event.preventDefault());
  box.addEventListener("change", () => {
    const pos = getPos();
    if (pos !== undefined) view.dispatch(view.state.tr.setNodeAttribute(pos, "checked", box.checked));
  });
  return {
    dom,
    contentDOM,
    update(next) {
      if (next.type !== node.type || next.attrs.checked === null) return false;
      paint(next);
      return true;
    },
    stopEvent: (event) => label.contains(event.target as Node),
    ignoreMutation: (mutation) => label.contains(mutation.target),
  };
};

export function kbNodeViews({ theme, imageBase, rawNote, editVisual }: Look): Record<string, NodeViewConstructor> {
  return {
    list_item: listItem,
    icon: drawn("span", "", (node) => <InlineMdIcon name={node.attrs.name} color={theme.accent} />),
    visual: drawn("div", "kb-visual-block", (node, getPos) => {
      const visual = readKbVisual(node.attrs.lang, node.attrs.source);
      return visual && <KbVisualFigure visual={visual} theme={theme} onEdit={() => editVisual(getPos() ?? 0)} />;
    }),
    raw_block: drawn("div", "kb-raw", (node) => (
      <>
        {/* El HTML y las definiciones no se pintan al leer: aquí se enseña su texto, para que nadie los borre sin saber que están. */}
        {/^\s*(?:<|\[[^\]]+\]:)/.test(node.attrs.source) ? <pre><code>{node.attrs.source}</code></pre> : <KbMarkdown content={node.attrs.source} theme={theme.id} imageBase={imageBase} />}
        <p className="kb-raw__note">{rawNote}</p>
      </>
    )),
    horizontal_rule: (node, view, getPos, ...rest) => {
      let index = 0;
      view.state.doc.nodesBetween(0, Math.min(getPos() ?? 0, view.state.doc.content.size), (other, pos) => {
        if (other.type === node.type && pos < (getPos() ?? 0)) index++;
      });
      return drawn("div", "", () => <KbMarkdownHr variant={getHrVariant(theme, index)} />)(node, view, getPos, ...rest);
    },
    image: (node) => {
      const dom = document.createElement("img");
      const paint = (image: PMNode) => {
        const src = kbImageSrc(image.attrs.src, imageBase);
        if (dom.getAttribute("src") !== src) dom.src = src;
        dom.alt = image.attrs.alt;
        dom.title = image.attrs.alt ? "" : "Sin descripción. Selecciónala y pulsa «Imagen» para ponerla";
      };
      paint(node);
      return {
        dom,
        update(next) {
          if (next.type !== node.type) return false;
          paint(next);
          return true;
        },
      };
    },
  };
}
