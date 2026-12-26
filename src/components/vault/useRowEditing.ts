"use client";

import { useRef, useState } from "react";

/** Abre y cierra la edición de una fila; al cerrar, el foco vuelve a su lápiz. */
export function useRowEditing() {
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  function stopEditing() {
    setEditing(false);
    requestAnimationFrame(() => editButton.current?.focus());
  }
  return { editing, editButton, startEditing: () => setEditing(true), stopEditing };
}
