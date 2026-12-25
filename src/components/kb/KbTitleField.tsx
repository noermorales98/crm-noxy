"use client";

import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from "react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  className?: string;
  onKeyDown?: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
};

/** Título editable que crece en alto: uno largo se ve entero. No admite saltos de línea. */
export const KbTitleField = forwardRef<HTMLTextAreaElement, Props>(function KbTitleField({ value, onChange, placeholder, label, className = "", onKeyDown }, ref) {
  const inner = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => inner.current as HTMLTextAreaElement);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    // Solo si cambia el ancho: el alto lo pone esta misma función.
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [value]);
  return (
    <textarea
      ref={inner}
      data-kb-title
      rows={1}
      // El límite de la base: un título más largo haría fallar el guardado entero.
      maxLength={191}
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/\s*\n+\s*/g, " "))}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      aria-label={label}
      className={`block w-full resize-none overflow-hidden border-none bg-transparent outline-none placeholder:opacity-60 ${className}`}
    />
  );
});
