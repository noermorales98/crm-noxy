import type { ButtonHTMLAttributes, Ref } from "react";
import { buttonClass, type ButtonSize, type ButtonVariant } from "./button-class";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Acción en curso: desactiva el botón, lo anuncia con aria-busy y muestra un indicador. */
  loading?: boolean;
  ref?: Ref<HTMLButtonElement>;
};

/**
 * Botón del CRM: una sola gramática para todas las acciones (DESIGN.md · Buttons).
 * `type` es "button" por defecto; pasa `type="submit"` en formularios.
 */
export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  type = "button",
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass({ variant, size, className })}
    >
      {loading && (
        <span
          aria-hidden="true"
          className="size-3.5 shrink-0 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin"
        />
      )}
      {children}
    </button>
  );
}
