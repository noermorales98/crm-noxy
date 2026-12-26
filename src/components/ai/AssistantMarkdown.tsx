"use client";

import { createContext, isValidElement, memo, useContext, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { ActionBlock } from "./ActionBlock";
import { ChartBlock } from "./ChartBlock";
import styles from "./assistant-markdown.module.css";

// El aviso de «se está escribiendo» viaja por contexto para que COMPONENTS sea siempre el mismo objeto: si cambiara en
// cada trozo que llega, React desmontaría las tarjetas y los gráficos ya dibujados y los volvería a pedir.
const Streaming = createContext(false);
const langOf = (className?: string) => /language-(\w+)/.exec(className ?? "")?.[1];

function Code({ className, children }: { className?: string; children?: ReactNode }) {
  const streaming = useContext(Streaming);
  const raw = String(children ?? "").replace(/\n$/, "");
  const lang = langOf(className);
  if (lang === "action") return <ActionBlock raw={raw} streaming={streaming} />;
  if (lang === "chart") return <ChartBlock raw={raw} streaming={streaming} />;
  return <code className={className}>{children}</code>;
}

/** Las tarjetas y los gráficos no van dentro de <pre>: heredaban la letra de código y su recuadro. */
function Pre({ children }: { children?: ReactNode }) {
  const lang = isValidElement<{ className?: string }>(children) ? langOf(children.props.className) : undefined;
  if (lang === "action" || lang === "chart") return <>{children}</>;
  return <pre tabIndex={0}>{children}</pre>;
}

const COMPONENTS: Components = {
  code: Code,
  pre: Pre,
  table: ({ children }) => (
    <div className={styles.tableScroll}>
      <table>{children}</table>
    </div>
  ),
  a: ({ href, children }) => (/^https?:/i.test(href ?? "") ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <a href={href}>{children}</a>),
};
const PLUGINS = [remarkGfm];

/** El texto de una respuesta de la IA, igual en el chat, en la burbuja y en pantalla completa. */
export const AssistantMarkdown = memo(function AssistantMarkdown({ content, streaming = false }: { content: string; streaming?: boolean }) {
  return (
    <Streaming.Provider value={streaming}>
      <div className={styles.prose}>
        <ReactMarkdown remarkPlugins={PLUGINS} components={COMPONENTS}>{content}</ReactMarkdown>
      </div>
    </Streaming.Provider>
  );
});
