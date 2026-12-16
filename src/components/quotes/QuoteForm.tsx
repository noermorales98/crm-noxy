"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useToast } from "@/src/context/ToastContext";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Delete01Icon } from "@hugeicons/core-free-icons";
import { input as inputCls, btnPrimary } from "@/src/lib/crm-ui";
import DatePicker from "@/src/components/DatePicker";
import { QuoteAiAssist } from "@/src/components/quotes/QuoteAiAssist";
import { dealToQuotePrefill } from "@/src/lib/deal-sales";

interface ItemRow {
  description: string;
  quantity: string;
  unitPrice: string;
  discount: string;
}

interface QuoteFormProps {
  mode: "create" | "edit";
  quoteId?: string;
}

const emptyItem: ItemRow = { description: "", quantity: "1", unitPrice: "", discount: "0" };

export default function QuoteForm({ mode, quoteId }: QuoteFormProps) {
  const router = useRouter();
  const { addToast } = useToast();
  // Al llegar desde un lead (/cotizaciones/nueva?dealId=…) la cotización queda ligada a él.
  const prefillDealId = useSearchParams().get("dealId");
  const [dealId, setDealId] = useState(mode === "create" ? (prefillDealId ?? "") : "");
  const [dealTitle, setDealTitle] = useState("");

  const [contacts, setContacts] = useState<any[]>([]);
  const [companies, setCompanies] = useState<any[]>([]);
  const [senderCompanyId, setSenderCompanyId] = useState("");
  const [contactId, setContactId] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientCompany, setClientCompany] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientAddress, setClientAddress] = useState("");

  const [currency, setCurrency] = useState("MXN");
  const [validUntil, setValidUntil] = useState("");
  const [taxRate, setTaxRate] = useState("16");
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState("");
  const [items, setItems] = useState<ItemRow[]>([{ ...emptyItem }]);
  const [splitPayment, setSplitPayment] = useState(false);
  const [depositPercent, setDepositPercent] = useState("50");

  const [loading, setLoading] = useState(mode === "edit");
  const [saving, setSaving] = useState(false);

  // Catálogo de contactos y empresas (remitentes) del CRM
  useEffect(() => {
    fetch("/api/contacts")
      .then((r) => (r.ok ? r.json() : []))
      .then(setContacts)
      .catch(() => {});
    fetch("/api/companies")
      .then((r) => (r.ok ? r.json() : []))
      .then(setCompanies)
      .catch(() => {});
  }, []);

  // Defaults desde la configuración (solo en creación)
  useEffect(() => {
    if (mode !== "create") return;
    fetch("/api/quote-settings")
      .then((r) => (r.ok ? r.json() : {}))
      .then((s: any) => {
        if (s.defaultCurrency && !prefillDealId) setCurrency(s.defaultCurrency);
        if (s.defaultTaxRate != null) setTaxRate(String(s.defaultTaxRate));
        if (s.defaultTerms) setTerms(s.defaultTerms);
        if (s.defaultSenderCompanyId) setSenderCompanyId(s.defaultSenderCompanyId);
      })
      .catch(() => {});
  }, [mode, prefillDealId]);

  // Cotización nueva desde un lead: cliente, moneda y un concepto con el valor del lead
  useEffect(() => {
    if (mode !== "create" || !prefillDealId) return;
    let cancelled = false;
    fetch(`/api/deals/${prefillDealId}`)
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "No se pudo cargar el deal");
        return r.json();
      })
      .then((deal) => {
        if (cancelled) return;
        const prefill = dealToQuotePrefill(deal);
        setDealId(prefill.dealId);
        setDealTitle(deal.title);
        setContactId(prefill.contactId);
        setClientName(prefill.clientName);
        setClientCompany(prefill.clientCompany);
        setClientEmail(prefill.clientEmail);
        setClientPhone(prefill.clientPhone);
        setCurrency(prefill.currency);
        setItems(prefill.items.map((it) => ({ description: it.description, quantity: String(it.quantity), unitPrice: String(it.unitPrice || ""), discount: String(it.discount) })));
      })
      .catch((err) => {
        if (cancelled) return;
        setDealId("");
        addToast(err.message || "No se pudo cargar el deal", "error");
      });
    return () => {
      cancelled = true;
    };
  }, [mode, prefillDealId, addToast]);

  // Cargar cotización en modo edición
  useEffect(() => {
    if (mode !== "edit" || !quoteId) return;
    fetch(`/api/quotes/${quoteId}`)
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json()).error || "Error");
        return r.json();
      })
      .then((q) => {
        setContactId(q.contactId || "");
        setDealId(q.dealId || "");
        setDealTitle(q.deal?.title || "");
        setSenderCompanyId(q.senderCompanyId || "");
        setClientName(q.clientName || "");
        setClientCompany(q.clientCompany || "");
        setClientEmail(q.clientEmail || "");
        setClientPhone(q.clientPhone || "");
        setClientAddress(q.clientAddress || "");
        setCurrency(q.currency || "MXN");
        setValidUntil(q.validUntil ? new Date(q.validUntil).toISOString().slice(0, 10) : "");
        setTaxRate(String(q.taxRate ?? 16));
        setNotes(q.notes || "");
        setTerms(q.terms || "");
        setSplitPayment(q.splitPayment === true);
        setDepositPercent(String(q.depositPercent ?? 50));
        setItems(
          (q.items || []).map((it: any) => ({
            description: it.description,
            quantity: String(it.quantity),
            unitPrice: String(it.unitPrice),
            discount: String(it.discount ?? 0),
          }))
        );
      })
      .catch((err) => addToast(err.message || "No se pudo cargar la cotización", "error"))
      .finally(() => setLoading(false));
  }, [mode, quoteId, addToast]);

  const pickContact = (id: string) => {
    setContactId(id);
    const contact = contacts.find((c) => c.id === id);
    if (contact) {
      setClientName(`${contact.firstName}${contact.lastName ? " " + contact.lastName : ""}`);
      setClientCompany(contact.company?.name || "");
      setClientEmail(contact.email || "");
      setClientPhone(contact.phone || "");
    }
  };

  const updateItem = (index: number, patch: Partial<ItemRow>) => {
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, ...patch } : it)));
  };

  const removeItem = (index: number) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  const totals = useMemo(() => {
    const parsed = items.map((it) => {
      const quantity = parseFloat(it.quantity) || 0;
      const unitPrice = parseFloat(it.unitPrice) || 0;
      const discount = Math.min(100, Math.max(0, parseFloat(it.discount) || 0));
      return quantity * unitPrice * (1 - discount / 100);
    });
    const subtotal = parsed.reduce((a, b) => a + b, 0);
    const rate = parseFloat(taxRate) || 0;
    const taxAmount = subtotal * (rate / 100);
    return { subtotal, taxAmount, total: subtotal + taxAmount };
  }, [items, taxRate]);

  const fmt = (n: number) => {
    try {
      return new Intl.NumberFormat("es-MX", { style: "currency", currency }).format(n);
    } catch {
      return `${currency} ${n.toFixed(2)}`;
    }
  };

  const aiContext = {
    clientName,
    clientCompany,
    currency,
    total: fmt(totals.total),
    items: items.map((it) => it.description.trim()).filter(Boolean),
  };

  const splitPreview = useMemo(() => {
    const pct = parseFloat(depositPercent);
    if (!splitPayment || !Number.isFinite(pct) || pct <= 0 || pct >= 100) return null;
    const depositAmount = Math.round(totals.total * (pct / 100) * 100) / 100;
    const finalAmount = Math.round((totals.total - depositAmount) * 100) / 100;
    return { pct, depositAmount, finalAmount, finalPct: Math.round((100 - pct) * 100) / 100 };
  }, [splitPayment, depositPercent, totals.total]);

  const itemTotal = (it: ItemRow) => {
    const quantity = parseFloat(it.quantity) || 0;
    const unitPrice = parseFloat(it.unitPrice) || 0;
    const discount = Math.min(100, Math.max(0, parseFloat(it.discount) || 0));
    return quantity * unitPrice * (1 - discount / 100);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) return addToast("El nombre del cliente es requerido", "error");
    const validItems = items.filter((it) => it.description.trim());
    if (validItems.length === 0) return addToast("Agrega al menos un ítem con descripción", "error");
    if (validItems.some((it) => !it.unitPrice || isNaN(parseFloat(it.unitPrice)))) {
      return addToast("Todos los ítems necesitan un precio unitario", "error");
    }
    if (splitPayment) {
      const pct = parseFloat(depositPercent);
      if (!Number.isFinite(pct) || pct <= 0 || pct >= 100) {
        return addToast("El porcentaje de anticipo debe ser un número entre 1 y 99", "error");
      }
    }

    setSaving(true);
    try {
      const payload = {
        contactId: contactId || null,
        dealId: dealId || null,
        senderCompanyId: senderCompanyId || null,
        clientName: clientName.trim(),
        clientCompany: clientCompany || null,
        clientEmail: clientEmail || null,
        clientPhone: clientPhone || null,
        clientAddress: clientAddress || null,
        currency,
        validUntil: validUntil || null,
        taxRate: parseFloat(taxRate) || 0,
        notes: notes || null,
        terms: terms || null,
        splitPayment,
        depositPercent: splitPayment ? parseFloat(depositPercent) : 50,
        items: validItems.map((it) => ({
          description: it.description.trim(),
          quantity: parseFloat(it.quantity) || 1,
          unitPrice: parseFloat(it.unitPrice) || 0,
          discount: parseFloat(it.discount) || 0,
        })),
      };

      const res = await fetch(mode === "edit" ? `/api/quotes/${quoteId}` : "/api/quotes", {
        method: mode === "edit" ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al guardar");

      addToast(mode === "edit" ? "Cotización actualizada." : `Cotización ${data.folio} creada.`, "success");
      router.push(`/cotizaciones/${data.folio}`);
    } catch (err: any) {
      addToast(err.message || "Error al guardar", "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-4 border-line border-t-gray-900 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto flex max-w-4xl flex-col gap-4 sm:gap-6">
      {/* ── Remitente ───────────────────────────────────────────────────── */}
      <section className="rounded-surface border border-line bg-surface-elevated p-4 sm:p-6">
        <h2 className="text-sm font-bold text-text-primary mb-1">Remitente</h2>
        <p className="text-xs text-text-secondary mb-4">
          La empresa que emite la cotización y desde cuyo correo se envía. Opcional: si no eliges una, se usan los datos manuales de la configuración.
        </p>
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-text-secondary">Empresa remitente (opcional)</label>
          <select value={senderCompanyId} onChange={(e) => setSenderCompanyId(e.target.value)} className={inputCls}>
            <option value="">— Sin empresa (datos manuales de configuración) —</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}{c.smtpHost ? "" : " (sin SMTP)"}
              </option>
            ))}
          </select>
          {senderCompanyId && !companies.find((c) => c.id === senderCompanyId)?.smtpHost && (
            <p className="text-xs text-amber-600 mt-1">
              Esta empresa no tiene SMTP configurado; el correo se intentará con el SMTP global. Configúralo en la sección Empresas.
            </p>
          )}
        </div>
      </section>

      {dealId && (
        <p className="flex flex-wrap items-center gap-2 rounded-control border border-line bg-surface-elevated px-4 py-3 text-sm text-text-secondary">
          Ligada al deal
          <a href={`/pipeline/${dealId}`} className="font-semibold text-text-primary underline underline-offset-2">{dealTitle || "ver deal"}</a>
          {mode === "create" && (
            <button type="button" onClick={() => setDealId("")} className="ml-auto text-xs font-medium text-text-secondary hover:text-text-primary">
              Quitar vínculo
            </button>
          )}
        </p>
      )}

      {/* ── Cliente ─────────────────────────────────────────────────────── */}
      <section className="rounded-surface border border-line bg-surface-elevated p-4 sm:p-6">
        <h2 className="text-sm font-bold text-text-primary mb-4">Cliente</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5 md:col-span-2">
            <label className="text-xs font-semibold text-text-secondary">Contacto existente del CRM</label>
            <select value={contactId} onChange={(e) => pickContact(e.target.value)} className={inputCls}>
              <option value="">— Capturar cliente nuevo —</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.firstName} {c.lastName || ""}{c.company?.name ? ` · ${c.company.name}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-text-secondary">Nombre *</label>
            <input required type="text" value={clientName} onChange={(e) => setClientName(e.target.value)} className={inputCls} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-text-secondary">Empresa</label>
            <input type="text" value={clientCompany} onChange={(e) => setClientCompany(e.target.value)} className={inputCls} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-text-secondary">Correo</label>
            <input type="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} className={inputCls} placeholder="cliente@empresa.com" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-text-secondary">Teléfono</label>
            <input type="tel" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} className={inputCls} />
          </div>
          <div className="flex flex-col gap-1.5 md:col-span-2">
            <label className="text-xs font-semibold text-text-secondary">Dirección fiscal</label>
            <input type="text" value={clientAddress} onChange={(e) => setClientAddress(e.target.value)} className={inputCls} />
          </div>
        </div>
      </section>

      {/* ── Ítems ───────────────────────────────────────────────────────── */}
      <section className="rounded-surface border border-line bg-surface-elevated p-4 sm:p-6">
        <h2 className="text-sm font-bold text-text-primary mb-4">Ítems</h2>
        <div className="hidden md:grid grid-cols-[1fr_90px_130px_110px_120px_36px] gap-2 mb-2">
          {["Descripción", "Cantidad", "Precio unit.", "Desc. %", "Total", ""].map((h) => (
            <p key={h} className="text-xs font-semibold text-text-secondary">{h}</p>
          ))}
        </div>
        <div className="flex flex-col gap-3 md:gap-2">
          {items.map((it, i) => (
            // Móvil: cada ítem es una tarjeta con sus campos rotulados; desde md, una fila de la tabla.
            <div key={i} className="grid grid-cols-3 gap-2 rounded-control border border-line p-3 md:grid-cols-[1fr_90px_130px_110px_120px_36px] md:items-center md:rounded-none md:border-0 md:p-0">
              <div className="col-span-3 flex flex-col gap-1 md:col-span-1">
                <input
                  type="text"
                  aria-label={`Descripción del ítem ${i + 1}`}
                  value={it.description}
                  onChange={(e) => updateItem(i, { description: e.target.value })}
                  placeholder={`Descripción del ítem ${i + 1}`}
                  className={inputCls}
                />
                <QuoteAiAssist
                  field="item"
                  currentText={it.description}
                  onApply={(text) => updateItem(i, { description: text })}
                  context={aiContext}
                />
              </div>
              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-xs font-semibold text-text-secondary md:sr-only">Cantidad</span>
                <input
                  type="number" min="0" step="any"
                  value={it.quantity}
                  onChange={(e) => updateItem(i, { quantity: e.target.value })}
                  className={inputCls}
                />
              </label>
              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-xs font-semibold text-text-secondary md:sr-only">Precio unit.</span>
                <input
                  type="number" min="0" step="any"
                  value={it.unitPrice}
                  onChange={(e) => updateItem(i, { unitPrice: e.target.value })}
                  placeholder="0.00"
                  className={inputCls}
                />
              </label>
              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-xs font-semibold text-text-secondary md:sr-only">Desc. %</span>
                <input
                  type="number" min="0" max="100" step="any"
                  value={it.discount}
                  onChange={(e) => updateItem(i, { discount: e.target.value })}
                  className={inputCls}
                />
              </label>
              <div className="col-span-3 flex items-center justify-between gap-2 md:contents">
                <p className="px-1 text-sm font-semibold tabular-nums text-text-primary">
                  <span className="text-xs font-medium text-text-secondary md:hidden">Total del ítem </span>
                  {fmt(itemTotal(it))}
                </p>
                <button
                  type="button"
                  onClick={() => removeItem(i)}
                  aria-label={`Quitar ítem ${i + 1}`}
                  className="flex size-11 items-center justify-center justify-self-end rounded-control text-text-secondary transition-colors hover:bg-danger-soft hover:text-danger lg:size-9"
                  title="Quitar ítem"
                >
                  <HugeiconsIcon icon={Delete01Icon} size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setItems((prev) => [...prev, { ...emptyItem }])}
          className="mt-4 flex min-h-11 items-center gap-2 text-sm font-medium text-text-secondary hover:text-text-primary px-3 py-2 rounded-control hover:bg-nav-hover transition-colors lg:min-h-9"
        >
          <HugeiconsIcon icon={Add01Icon} size={14} />
          Agregar ítem
        </button>

        {/* Totales */}
        <div className="mt-6 flex flex-col gap-1.5 border-t border-line pt-4 sm:items-end">
          <div className="flex items-center justify-between gap-6 text-sm">
            <span className="text-text-secondary">Subtotal</span>
            <span className="text-right font-medium tabular-nums sm:w-32">{fmt(totals.subtotal)}</span>
          </div>
          <div className="flex items-center justify-between gap-6 text-sm">
            <label className="flex items-center gap-2 text-text-secondary">
              Impuestos
              <input
                type="number" min="0" max="100" step="any"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className={`${inputCls} !w-20 !py-1 text-right`}
                title="Tasa de impuesto (%)"
              />
              %
            </label>
            <span className="text-right font-medium tabular-nums sm:w-32">{fmt(totals.taxAmount)}</span>
          </div>
          <div className="flex items-center justify-between gap-6 pt-1 text-base">
            <span className="font-bold text-text-primary">Total</span>
            <span className="text-right font-bold tabular-nums sm:w-32">{fmt(totals.total)}</span>
          </div>
        </div>
      </section>

      {/* ── Condiciones ─────────────────────────────────────────────────── */}
      <section className="rounded-surface border border-line bg-surface-elevated p-4 sm:p-6">
        <h2 className="text-sm font-bold text-text-primary mb-4">Condiciones</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-text-secondary">Moneda</label>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputCls}>
              <option value="MXN">MXN — Peso mexicano</option>
              <option value="USD">USD — Dólar estadounidense</option>
              <option value="EUR">EUR — Euro</option>
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-text-secondary">Vigencia (fecha de expiración)</label>
            <DatePicker
              value={validUntil}
              onChange={setValidUntil}
              placeholder="Sin fecha de expiración"
            />
          </div>
          <div className="flex flex-col gap-1.5 md:col-span-2">
            <label className="text-xs font-semibold text-text-secondary">Notas</label>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className={inputCls} placeholder="Notas visibles para el cliente…" />
            <QuoteAiAssist field="notes" currentText={notes} onApply={setNotes} context={aiContext} />
          </div>
          <div className="flex flex-col gap-1.5 md:col-span-2">
            <label className="text-xs font-semibold text-text-secondary">Términos y condiciones</label>
            <textarea value={terms} onChange={(e) => setTerms(e.target.value)} rows={3} className={inputCls} placeholder="Condiciones de pago, tiempos de entrega, garantías…" />
            <QuoteAiAssist field="terms" currentText={terms} onApply={setTerms} context={aiContext} />
          </div>
        </div>
      </section>

      {/* ── Pagos parciales ─────────────────────────────────────────────── */}
      <section className="rounded-surface border border-line bg-surface-elevated p-4 sm:p-6">
        <h2 className="text-sm font-bold text-text-primary mb-1">Pagos parciales</h2>
        <p className="text-xs text-text-secondary mb-4">
          Divide el cobro en un pago inicial (anticipo) y un pago final. Se generan dos links de pago cuando el cliente acepta.
        </p>
        <label data-check-ignore-tap className="flex min-h-11 items-center gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={splitPayment}
            onChange={(e) => setSplitPayment(e.target.checked)}
            className="w-4 h-4 rounded accent-action-ink"
          />
          <span className="text-sm font-medium text-text-primary">
            Dividir el cobro en dos pagos (anticipo + pago final)
          </span>
        </label>
        {splitPayment && (
          <div className="mt-4 flex flex-col gap-3">
            <div className="flex flex-col gap-1.5 max-w-[220px]">
              <label className="text-xs font-semibold text-text-secondary">% de anticipo</label>
              <input
                type="number"
                min="1"
                max="99"
                step="any"
                value={depositPercent}
                onChange={(e) => setDepositPercent(e.target.value)}
                className={inputCls}
              />
            </div>
            {splitPreview ? (
              <p className="text-sm text-text-secondary">
                Pago inicial: <span className="font-semibold text-text-primary">{fmt(splitPreview.depositAmount)}</span> ({splitPreview.pct}%)
                {" · "}
                Pago final: <span className="font-semibold text-text-primary">{fmt(splitPreview.finalAmount)}</span> ({splitPreview.finalPct}%)
              </p>
            ) : (
              <p className="text-xs text-amber-600">Ingresa un porcentaje entre 1 y 99.</p>
            )}
          </div>
        )}
      </section>

      {/* ── Acciones ────────────────────────────────────────────────────── */}
      {/* Barra fija al pie: el total y la acción siempre a la vista en un formulario largo.
          En el móvil queda por encima de la barra de navegación flotante. */}
      <div className="sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] z-10 flex items-center gap-2 rounded-surface border border-line bg-surface-elevated px-4 py-2.5 lg:bottom-4">
        <p className="mr-auto min-w-0 text-sm text-text-secondary">
          Total <span className="font-bold tabular-nums text-text-primary">{fmt(totals.total)}</span>
        </p>
        <button
          type="button"
          onClick={() => router.back()}
          className="min-h-11 rounded-control px-4 py-2.5 text-sm font-medium text-text-secondary transition-colors hover:bg-nav-hover max-sm:hidden lg:min-h-10"
        >
          Cancelar
        </button>
        <button type="submit" disabled={saving} className={btnPrimary}>
          {saving ? "Guardando…" : mode === "edit" ? "Guardar cambios" : "Crear cotización"}
        </button>
      </div>
    </form>
  );
}
