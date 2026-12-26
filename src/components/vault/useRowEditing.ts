"use client";

import { useRef, useState } from "react";

/** Abre y cierra la edición de una fila; al cerrar, el foco vuelve a su lápiz. */
export function useRowEditing(onEditing?: (editing: boolean) => void) {
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  function change(next: boolean) {
    setEditing(next);
    onEditing?.(next);
  }
  function stopEditing() {
    change(false);
    requestAnimationFrame(() => editButton.current?.focus());
  }
  return { editing, editButton, startEditing: () => change(true), stopEditing };
}
