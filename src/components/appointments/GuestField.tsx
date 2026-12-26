"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { input as inputCls } from "@/src/lib/crm-ui";
import { matchesText, vaultRequest } from "@/src/lib/vault-ui";

export type GuestContact = { id: string; firstName: string; lastName: string | null; email: string | null; phone: string | null };

const MAX = 6;
export const contactName = (contact: GuestContact) => `${contact.firstName} ${contact.lastName ?? ""}`.trim();

type GuestFieldProps = {
  id: string;
  value: string;
  onChange: (name: string) => void;
  onPick: (contact: GuestContact) => void;
  /** Cuando la cita ya viene de un contacto, deal o cliente no se sugiere a nadie más. */
  suggest: boolean;
  error?: string;
};

/** «Con quién»: se escribe libre, y si coincide con un contacto se puede elegir para rellenar correo y teléfono. */
export default function GuestField({ id, value, onChange, onPick, suggest, error }: GuestFieldProps) {
  const [contacts, setContacts] = useState<GuestContact[]>([]);
  const asked = useRef(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  // Los contactos se piden al entrar en el campo; si fallan, el campo sigue siendo texto normal.
  const load = async () => {
    if (!suggest || asked.current) return;
    asked.current = true;
    const result = await vaultRequest<GuestContact[]>("cargar los contactos", "/api/contacts");
    if (result.ok && Array.isArray(result.data)) setContacts(result.data);
    else asked.current = false;
  };

  const results = suggest && value.trim().length >= 2 ? contacts.filter((contact) => matchesText(value, contactName(contact), contact.email)).slice(0, MAX) : [];
  const shown = open && results.length > 0;

  const choose = (contact: GuestContact) => {
    setOpen(false);
    setActive(-1);
    onPick(contact);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!shown) return;
    if (event.key === "Escape") {
      // Cierra solo la lista: que el Esc no llegue a la ventana.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (current < 0 ? (step > 0 ? 0 : results.length - 1) : (current + step + results.length) % results.length));
    } else if (event.key === "Enter" && results[active]) {
      event.preventDefault();
      choose(results[active]);
    }
  };

  return (
    <div className="flex flex-col gap-1.5" onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}>
      <input
        id={id}
        value={value}
        onFocus={() => void load()}
        onChange={(event) => {
          onChange(event.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        role={suggest ? "combobox" : undefined}
        aria-expanded={suggest ? shown : undefined}
        aria-controls={shown ? `${id}-list` : undefined}
        aria-autocomplete={suggest ? "list" : undefined}
        aria-activedescendant={shown && results[active] ? `${id}-option-${active}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        placeholder={suggest ? "Escribe un nombre o busca un contacto" : "Nombre de la persona"}
        autoComplete="off"
        className={inputCls}
      />
      {/* Dentro del formulario y no flotando: así no lo recorta la ventana. */}
      {shown && (
        <ul id={`${id}-list`} role="listbox" aria-label="Contactos" onMouseDown={(event) => event.preventDefault()} className="rounded-surface border border-line bg-surface-elevated p-1">
          {results.map((contact, index) => (
            <li
              key={contact.id}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseMove={() => setActive(index)}
              onClick={() => choose(contact)}
              className={`flex min-h-11 cursor-pointer flex-col justify-center rounded-control px-2.5 py-1 text-sm text-text-primary ${index === active ? "bg-nav-hover" : ""}`}
            >
              <span className="truncate font-medium">{contactName(contact)}</span>
              {contact.email && <span className="truncate text-xs text-text-secondary">{contact.email}</span>}
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="sr-only">{shown ? `${results.length} contactos coinciden` : ""}</p>
    </div>
  );
}
