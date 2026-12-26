"use client";

import { isValidElement, memo, useContext, useMemo, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { dropRepeatedCharts } from "@/src/lib/assistant-answer";
import { ActionBlock } from "./ActionBlock";
import { AnswerScopeContext } from "./answer-scope";
import { ChartBlock } from "./ChartBlock";
import styles from "./assistant-markdown.module.css";

const langOf = (className?: string) => /language-(\w+)/.exec(className ?? "")?.[1];

function Code({ className, children }: { className?: string; children?: ReactNode }) {
  const { streaming } = useContext(AnswerScopeContext);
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
  // Con foco propio, una tabla ancha también se desplaza con las flechas.
  table: ({ children }) => (
    <div className={styles.tableScroll} role="region" aria-label="Tabla de la respuesta" tabIndex={0}>
      <table>{children}</table>
    </div>
  ),
  a: ({ href, children }) => (/^https?:/i.test(href ?? "") ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <a href={href}>{children}</a>),
};
const PLUGINS = [remarkGfm];

/** El texto de una respuesta de la IA, igual en el chat, en la burbuja y en pantalla completa. */
export const AssistantMarkdown = memo(function AssistantMarkdown({ content, streaming = false, fresh = false, chatId }: { content: string; streaming?: boolean; fresh?: boolean; chatId?: string }) {
  const scope = useMemo(() => ({ streaming, fresh, chatId }), [streaming, fresh, chatId]);
  const text = useMemo(() => dropRepeatedCharts(content), [content]);
  return (
    <AnswerScopeContext.Provider value={scope}>
      <div className={`${styles.prose} ${streaming ? styles.writing : ""}`}>
        <ReactMarkdown remarkPlugins={PLUGINS} components={COMPONENTS}>{text}</ReactMarkdown>
      </div>
    </AnswerScopeContext.Provider>
  );
});
