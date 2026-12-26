"use client";

import { Children, isValidElement, useMemo, type ComponentProps, type ReactElement } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { HugeiconsIcon } from "@hugeicons/react";
import * as HugeIconsAll from "@hugeicons/core-free-icons";
import KbMarkdownHr from "@/src/components/kb/KbMarkdownHr";
import { KbVisualFigure } from "@/src/components/kb/KbVisualFigure";
import { remarkKbCallouts } from "@/src/lib/kb-callout";
import { readKbVisual } from "@/src/lib/kb-visual";
import {
  getMarkdownTheme,
  getHrVariant,
  themeCssVars,
  type KbMarkdownThemeId,
  type KbMarkdownThemeTokens,
} from "@/src/lib/kb-markdown-themes";
import { kbImageSrc } from "@/src/lib/kb-image";

const LONG_DASH_LINE = /^[ \t]*-{8,}[ \t]*$/;

function withoutLongDashLines(content: string): string {
  return content
    .split("\n")
    .filter((line) => !LONG_DASH_LINE.test(line))
    .join("\n");
}

export function InlineMdIcon({ name, color }: { name: string; color: string }) {
  const key = `${name.replace(/Icon$/, "")}Icon` as keyof typeof HugeIconsAll;
  const icon = (HugeIconsAll as Record<string, unknown>)[key];
  if (!icon) {
    return (
      <code>{name}</code>
    );
  }
  return (
    <span className="inline-flex items-center justify-center w-5 h-5 align-middle mx-0.5 relative top-[-1px]">
      <HugeiconsIcon icon={icon as never} size={16} color={color} />
    </span>
  );
}

function buildComponents(allowImages: boolean, theme: KbMarkdownThemeTokens, imageBase?: string) {
  let hrIndex = 0;

  return {
    h1: (p: ComponentProps<"h1">) => <h1 className="kb-h1" {...p} />,
    h2: (p: ComponentProps<"h2">) => <h2 {...p} />,
    h3: (p: ComponentProps<"h3">) => <h3 {...p} />,
    h4: (p: ComponentProps<"h4">) => <h4 {...p} />,
    p: (p: ComponentProps<"p">) => <p {...p} />,
    strong: (p: ComponentProps<"strong">) => <strong {...p} />,
    em: (p: ComponentProps<"em">) => <em {...p} />,
    del: (p: ComponentProps<"del">) => <del {...p} />,
    // react-markdown ya no dice si el código va en línea; `icon:Nombre` solo se escribe así y en una sola palabra.
    code: ({ children, className, ...p }: ComponentProps<"code">) => {
      const name = !className && typeof children === "string" ? /^icon:([A-Za-z0-9]+)$/.exec(children)?.[1] : undefined;
      return name ? <InlineMdIcon name={name} color={theme.accent} /> : <code className={className} {...p}>{children}</code>;
    },
    pre: (p: ComponentProps<"pre">) => {
      const code = isValidElement(p.children) ? (p.children as ReactElement<ComponentProps<"code">>).props : null;
      const lang = /language-(\S+)/.exec(code?.className ?? "")?.[1];
      const visual = typeof code?.children === "string" ? readKbVisual(lang, code.children) : null;
      return visual ? <KbVisualFigure visual={visual} theme={theme} /> : <pre {...p} />;
    },
    blockquote: (p: ComponentProps<"blockquote">) => <blockquote {...p} />,
    ul: ({ className, ...p }: ComponentProps<"ul">) => (
      <ul className={[className, "kb-list"].filter(Boolean).join(" ")} {...p} />
    ),
    ol: ({ className, ...p }: ComponentProps<"ol">) => (
      <ol className={[className, "kb-list"].filter(Boolean).join(" ")} {...p} />
    ),
    li: ({ children, ...p }: ComponentProps<"li">) => {
      if (!p.className?.includes("task-list-item")) return <li {...p}>{children}</li>;
      // La casilla va a un lado y todo lo demás junto: suelto, una negrita o un enlace saldrían en columnas aparte.
      const parts = Children.toArray(children);
      const box = isValidElement(parts[0]) && parts[0].type === "input" ? parts.shift() : null;
      return <li {...p}>{box}<div className="min-w-0 flex-1">{parts}</div></li>;
    },
    table: (p: ComponentProps<"table">) => (
      <div className="kb-table-wrap" tabIndex={0} role="region" aria-label="Tabla">
        <table {...p} />
      </div>
    ),
    thead: (p: ComponentProps<"thead">) => <thead {...p} />,
    tbody: (p: ComponentProps<"tbody">) => <tbody {...p} />,
    tr: (p: ComponentProps<"tr">) => <tr {...p} />,
    th: (p: ComponentProps<"th">) => <th {...p} />,
    td: (p: ComponentProps<"td">) => <td {...p} />,
    hr: () => {
      const variant = getHrVariant(theme, hrIndex++);
      return <KbMarkdownHr variant={variant} />;
    },
    a: ({ href, children, ...p }: ComponentProps<"a">) => (
      <a href={href} target="_blank" rel="noopener noreferrer" {...p}>
        {children}
      </a>
    ),
    // Con `allowImages` en falso (notas de terceros) no se pide ninguna imagen externa: se muestra el texto alternativo.
    img: ({ src, alt, ...p }: ComponentProps<"img">) =>
      allowImages ? <img src={typeof src === "string" ? kbImageSrc(src, imageBase) : src} alt={alt} {...p} /> : <span className="text-text-secondary">{alt ? `[imagen: ${alt}]` : "[imagen]"}</span>,
  };
}

/** Las clases que visten un documento con su tema; las comparten la lectura y la hoja donde se escribe. */
export const kbProseClass = (theme: KbMarkdownThemeTokens) =>
  `kb-prose kb-prose--${theme.id} kb-quote--${theme.quoteStyle} kb-heading--${theme.headingStyle}`;

interface KbMarkdownProps {
  content: string;
  theme?: KbMarkdownThemeId | string | null;
  themeTokens?: KbMarkdownThemeTokens;
  className?: string;
  /** `false` = no cargar imágenes (contenido de terceros, como las notas de reuniones). Por defecto sí, como en /kb. */
  allowImages?: boolean;
  /** Quien mira por un enlace público pide las imágenes subidas a esta ruta, no a la del equipo. */
  imageBase?: string;
}

export default function KbMarkdown({
  content,
  theme = "minimal",
  themeTokens,
  className = "",
  allowImages = true,
  imageBase,
}: KbMarkdownProps) {
  const resolved = themeTokens ?? getMarkdownTheme(theme);
  const rendered = useMemo(() => withoutLongDashLines(content), [content]);
  const components = useMemo(
    () => buildComponents(allowImages, resolved, imageBase),
    [allowImages, resolved, imageBase, content]
  );

  return (
    <div className={`kb-prose-sheet ${className}`.trim()}>
      <div
        className={kbProseClass(resolved)}
        style={themeCssVars(resolved)}
      >
        <ReactMarkdown remarkRehypeOptions={{ footnoteLabel: "Notas al pie", footnoteBackLabel: "Volver al texto" }} remarkPlugins={[remarkGfm, remarkKbCallouts]} components={components}>
          {rendered}
        </ReactMarkdown>
      </div>
    </div>
  );
}
