"use client";

import { createContext, useContext, useCallback, ReactNode } from "react";
import { sileo, Toaster } from "sileo";
import { play } from "cuelume";
import "sileo/styles.css";

export type ToastType = "success" | "error" | "warning" | "info";

/** Acción opcional dentro del aviso, p. ej. «Deshacer». */
export type ToastAction = {
  label: string;
  onClick: () => void;
  /** Con id, el aviso tiene hueco propio: otro aviso no lo reemplaza, y se puede cerrar con `dismissToast`. */
  id?: string;
};

interface ToastContextValue {
  addToast: (message: string, type?: ToastType, action?: ToastAction) => void;
  dismissToast: (id: string) => void;
}

const SILEO_METHODS = {
  success: sileo.success,
  error: sileo.error,
  warning: sileo.warning,
  info: sileo.info,
} as const;

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const addToast = useCallback((message: string, type: ToastType = "info", action?: ToastAction) => {
    // `id` funciona en sileo, aunque sus tipos no lo declaran.
    const options: Parameters<typeof sileo.info>[0] & { id?: string } = {
      title: message,
      // Con acción, el aviso dura más para que dé tiempo a usarla.
      ...(action ? { button: { title: action.label, onClick: action.onClick }, duration: 6000, ...(action.id ? { id: action.id } : {}) } : {}),
    };
    SILEO_METHODS[type](options);
    if (type === "success") play("success");
    else if (type === "error") play("droplet");
  }, []);

  const dismissToast = useCallback((id: string) => sileo.dismiss(id), []);

  return (
    <ToastContext.Provider value={{ addToast, dismissToast }}>
      <Toaster
        position="top-center"
        offset={{ top: 20 }}
        theme="light"
        options={{ duration: 4000 }}
      />
      {children}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
