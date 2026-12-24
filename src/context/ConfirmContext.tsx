"use client";

import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { useDialog } from "@/src/components/ui/useDialog";
import { Alert01Icon, InformationCircleIcon, ShieldUserIcon } from "@hugeicons/core-free-icons";

type ConfirmOptions = {
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "danger" | "warning" | "info";
  /** Casilla opcional bajo el texto (p. ej. «Avisar por correo»); su valor vuelve en `confirmDetailed`. */
  checkbox?: { label: string; defaultChecked?: boolean };
};

type ConfirmResult = { confirmed: boolean; checked: boolean };

type ConfirmContextType = {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  confirmDetailed: (options: ConfirmOptions) => Promise<ConfirmResult>;
};

const ConfirmContext = createContext<ConfirmContextType | undefined>(undefined);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<ConfirmOptions | null>(null);

  const [checked, setChecked] = useState(false);

  const resolver = useRef<((value: ConfirmResult) => void) | null>(null);
  const checkedRef = useRef(false);

  const confirmDetailed = useCallback((opts: ConfirmOptions) => {
    setOptions(opts);
    checkedRef.current = opts.checkbox?.defaultChecked ?? false;
    setChecked(checkedRef.current);
    setIsOpen(true);
    return new Promise<ConfirmResult>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const confirm = useCallback(async (opts: ConfirmOptions) => (await confirmDetailed(opts)).confirmed, [confirmDetailed]);

  const handleConfirm = () => {
    setIsOpen(false);
    if (resolver.current) resolver.current({ confirmed: true, checked: checkedRef.current });
  };

  const handleCancel = () => {
    setIsOpen(false);
    if (resolver.current) resolver.current({ confirmed: false, checked: false });
  };

  // Escape cancela y Tab no sale del aviso. El foco empieza en el botón que no hace nada irreversible.
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialog(dialogRef, isOpen, handleCancel);
  useEffect(() => {
    if (isOpen) cancelRef.current?.focus();
  }, [isOpen]);

  return (
    <ConfirmContext.Provider value={{ confirm, confirmDetailed }}>
      {children}
      {isOpen && options && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/20 p-4">
          <div
            ref={dialogRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            aria-describedby="confirm-description"
            className="bg-surface-elevated rounded-lg w-full max-w-md overflow-hidden flex flex-col p-6">
            <div className="flex items-start gap-4 mb-4">
              <div className={`p-3 rounded-lg shrink-0 flex items-center justify-center ${options.variant === "danger" ? "bg-red-100 text-red-600" :
                  options.variant === "warning" ? "bg-amber-100 text-amber-600" :
                    "bg-blue-100 text-blue-600"
                }`}>
                {options.variant === "danger" && <HugeiconsIcon icon={ShieldUserIcon} size={24} />}
                {options.variant === "warning" && <HugeiconsIcon icon={Alert01Icon} size={24} />}
                {(!options.variant || options.variant === "info") && <HugeiconsIcon icon={InformationCircleIcon} size={24} />}
              </div>
              <div className="mt-1">
                <h3 id="confirm-title" className="text-xl font-bold text-text-primary leading-tight">
                  {options.title}
                </h3>
                <p id="confirm-description" className="text-[15px] text-text-secondary mt-2 leading-relaxed">
                  {options.description}
                </p>
                {options.checkbox && (
                  <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2 text-sm text-text-primary">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) => {
                        checkedRef.current = event.target.checked;
                        setChecked(event.target.checked);
                      }}
                      className="size-4"
                    />
                    {options.checkbox.label}
                  </label>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-4 pt-4 border-t border-border-subtle">
              <button
                ref={cancelRef}
                type="button"
                onClick={handleCancel}
                className="px-5 py-2.5 rounded-lg text-sm font-semibold text-text-primary bg-nav-active hover:bg-nav-hover transition-colors"
              >
                {options.cancelText || "Cancelar"}
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className={`px-5 py-2.5 rounded-lg text-sm font-semibold text-white transition-colors ${options.variant === "danger" ? "bg-red-600 hover:bg-red-700" :
                    options.variant === "warning" ? "bg-amber-600 hover:bg-amber-700" :
                      "bg-action-primary hover:opacity-90"
                  }`}
              >
                {options.confirmText || "Confirmar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const context = useContext(ConfirmContext);
  if (!context) {
    throw new Error("useConfirm must be used within a ConfirmProvider");
  }
  return context;
}
