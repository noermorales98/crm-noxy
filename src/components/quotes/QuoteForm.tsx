"use client";

import { contactCompany } from "@/src/lib/contact-company";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useToast } from "@/src/context/ToastContext";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, ArrowDown01Icon, Cancel01Icon, Delete01Icon } from "@hugeicons/core-free-icons";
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
  // Datos del cliente: con un contacto elegido se ven en una línea; los opcionales del cliente nuevo van plegados.
  const [showClientFields, setShowClientFields] = useState(false);
  const [showMoreClient, setShowMoreClient] = useState(false);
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
    setShowClientFields(false);
    const contact = contacts.find((c) => c.id === id);
    if (contact) {
      setClientName(`${contact.firstName}${contact.lastName ? " " + contact.lastName : ""}`);
      setClientCompany(contactCompany(contact) || "");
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

  const selectedContact = contacts.find((c) => c.id === contactId);
  const senderWithoutSmtp = senderCompanyId && !companies.find((c) => c.id === senderCompanyId)?.smtpHost;
  const label = "text-xs font-semibold text-text-secondary";
  const card = "rounded-surface border border-line bg-surface-elevated";

  return (
    // Escritorio: el contenido a la izquierda y el resumen fijo a la derecha, para no bajar hasta el final a crear.
    // Móvil: una columna corta; lo opcional (datos extra del cliente, notas y términos) va plegado.
    <form onSubmit={handleSubmit} className="mx-auto grid max-w-6xl items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-4">
        {/* ── Cliente ───────────────────────────────────────────────────── */}
        <section aria-labelledby="quote-client" className={`${card} p-4`}>
          <div className="flex items-center justify-between gap-2">
            <h2 id="quote-client" className="text-sm font-semibold text-text-primary">Cliente</h2>
            {dealId && (
              <p className="flex min-w-0 items-center gap-1.5 text-xs text-text-secondary">
                <span className="shrink-0">Deal</span>
                <a href={`/pipeline/${dealId}`} className="truncate font-semibold text-text-primary underline underline-offset-2">{dealTitle || "ver deal"}</a>
                {mode === "create" && (
                  <button type="button" onClick={() => setDealId("")} aria-label="Quitar vínculo con el deal" title="Quitar vínculo" className="flex size-11 shrink-0 items-center justify-center rounded-control hover:bg-nav-hover hover:text-text-primary lg:size-7">
                    <HugeiconsIcon icon={Cancel01Icon} size={12} aria-hidden="true" />
                  </button>
                )}
              </p>
            )}
          </div>
          <label className="sr-only" htmlFor="quote-contact">Contacto del CRM</label>
          <select id="quote-contact" value={contactId} onChange={(e) => pickContact(e.target.value)} className={`${inputCls} mt-3`}>
            <option value="">+ Cliente nuevo (sin contacto en el CRM)</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.firstName} {c.lastName || ""}{contactCompany(c) ? ` · ${contactCompany(c)}` : ""}
              </option>
            ))}
          </select>

          {selectedContact && !showClientFields ? (
            <div className="mt-2 flex items-center gap-2 text-sm">
              <p className="min-w-0 flex-1 truncate text-text-secondary">
                {[clientCompany, clientEmail, clientPhone].filter(Boolean).join(" · ") || "Sin datos de contacto"}
              </p>
              <button type="button" onClick={() => setShowClientFields(true)} className="min-h-11 shrink-0 rounded-control px-2 text-sm font-semibold text-action-ink hover:underline lg:min-h-8">
                Editar datos
              </button>
            </div>
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className={label}>Nombre *</span>
                <input required type="text" value={clientName} onChange={(e) => setClientName(e.target.value)} className={inputCls} autoComplete="off" />
              </label>
              <label className="flex flex-col gap-1">
                <span className={label}>Correo</span>
                <input type="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} className={inputCls} placeholder="cliente@empresa.com" />
              </label>
              {showMoreClient || clientCompany || clientPhone || clientAddress ? (
                <>
                  <label className="flex flex-col gap-1">
                    <span className={label}>Empresa</span>
                    <input type="text" value={clientCompany} onChange={(e) => setClientCompany(e.target.value)} className={inputCls} />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className={label}>Teléfono</span>
                    <input type="tel" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} className={inputCls} />
                  </label>
                  <label className="flex flex-col gap-1 sm:col-span-2">
                    <span className={label}>Dirección fiscal</span>
                    <input type="text" value={clientAddress} onChange={(e) => setClientAddress(e.target.value)} className={inputCls} />
                  </label>
                </>
              ) : (
                <button type="button" onClick={() => setShowMoreClient(true)} className="flex min-h-11 items-center gap-1.5 justify-self-start rounded-control text-sm font-semibold text-action-ink hover:underline sm:col-span-2 lg:min-h-8">
                  <HugeiconsIcon icon={Add01Icon} size={14} aria-hidden="true" />
                  Empresa, teléfono y dirección
                </button>
              )}
            </div>
          )}
        </section>

        {/* ── Conceptos ─────────────────────────────────────────────────── */}
        <section aria-labelledby="quote-items" className={`${card} p-4`}>
          <h2 id="quote-items" className="mb-3 text-sm font-semibold text-text-primary">Conceptos</h2>
          <div className="mb-1.5 hidden grid-cols-[minmax(0,1fr)_4.5rem_7rem_4.5rem_6.5rem_2.25rem] gap-2 md:grid">
            {["Descripción", "Cant.", "Precio unit.", "Desc. %", "Importe", ""].map((h, idx) => (
              <p key={idx} className={`${label} ${idx === 4 ? "text-right" : ""}`}>{h}</p>
            ))}
          </div>
          <div className="flex flex-col divide-y divide-line md:divide-y-0">
            {items.map((it, i) => (
              // Móvil: descripción arriba y cantidad / precio / descuento en una fila. Desde md: una fila de tabla.
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_4.25rem_2.75rem] items-start gap-2 py-3 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1fr)_4.5rem_7rem_4.5rem_6.5rem_2.25rem] md:py-1.5">
                <div className="col-span-4 flex min-w-0 flex-col md:col-span-1">
                  <input
                    type="text"
                    aria-label={`Descripción del concepto ${i + 1}`}
                    value={it.description}
                    onChange={(e) => updateItem(i, { description: e.target.value })}
                    placeholder="Descripción"
                    className={inputCls}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <QuoteAiAssist field="item" currentText={it.description} onApply={(text) => updateItem(i, { description: text })} context={aiContext} />
                    <span className="text-sm font-semibold tabular-nums text-text-primary md:hidden">{fmt(itemTotal(it))}</span>
                  </div>
                </div>
                <label className="flex min-w-0 flex-col gap-1">
                  <span className={`${label} md:sr-only`}>Cant.</span>
                  <input type="number" min="0" step="any" inputMode="decimal" value={it.quantity} onChange={(e) => updateItem(i, { quantity: e.target.value })} className={inputCls} />
                </label>
                <label className="flex min-w-0 flex-col gap-1">
                  <span className={`${label} md:sr-only`}>Precio unit.</span>
                  <input type="number" min="0" step="any" inputMode="decimal" value={it.unitPrice} onChange={(e) => updateItem(i, { unitPrice: e.target.value })} placeholder="0.00" className={inputCls} />
                </label>
                <label className="flex min-w-0 flex-col gap-1">
                  <span className={`${label} md:sr-only`}>Desc. %</span>
                  <input type="number" min="0" max="100" step="any" inputMode="decimal" value={it.discount} onChange={(e) => updateItem(i, { discount: e.target.value })} className={inputCls} />
                </label>
                <p className="hidden min-h-11 items-center justify-end text-sm font-semibold tabular-nums text-text-primary md:flex">{fmt(itemTotal(it))}</p>
                <button
                  type="button"
                  onClick={() => removeItem(i)}
                  disabled={items.length === 1}
                  aria-label={`Quitar concepto ${i + 1}`}
                  title="Quitar concepto"
                  className="flex size-11 items-center justify-center self-end rounded-control text-text-secondary transition-colors hover:bg-danger-soft hover:text-danger disabled:opacity-30 disabled:hover:bg-transparent md:self-start lg:size-10 lg:mt-1"
                >
                  <HugeiconsIcon icon={Delete01Icon} size={15} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setItems((prev) => [...prev, { ...emptyItem }])}
            className="mt-2 flex min-h-11 items-center gap-2 rounded-control px-2 text-sm font-semibold text-action-ink hover:bg-nav-hover lg:min-h-10"
          >
            <HugeiconsIcon icon={Add01Icon} size={14} aria-hidden="true" />
            Agregar concepto
          </button>
        </section>

        {/* ── Notas y términos (plegado) ────────────────────────────────── */}
        <details className={`${card} group`} open={mode === "edit" && Boolean(notes)}>
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-sm font-semibold text-text-primary [&::-webkit-details-marker]:hidden">
            Notas y términos
            <span className="min-w-0 flex-1 truncate text-xs font-normal text-text-secondary">
              {[notes && "con notas", terms && "términos cargados"].filter(Boolean).join(" · ") || "Opcional"}
            </span>
            <HugeiconsIcon icon={ArrowDown01Icon} size={16} aria-hidden="true" className="shrink-0 text-text-secondary transition-transform group-open:rotate-180" />
          </summary>
          <div className="grid gap-3 border-t border-line p-4 md:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className={label}>Notas para el cliente</span>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} className={inputCls} placeholder="Notas visibles para el cliente…" />
              <QuoteAiAssist field="notes" currentText={notes} onApply={setNotes} context={aiContext} />
            </label>
            <label className="flex flex-col gap-1">
              <span className={label}>Términos y condiciones</span>
              <textarea value={terms} onChange={(e) => setTerms(e.target.value)} rows={4} className={inputCls} placeholder="Condiciones de pago, tiempos de entrega, garantías…" />
              <QuoteAiAssist field="terms" currentText={terms} onApply={setTerms} context={aiContext} />
            </label>
          </div>
        </details>
      </div>

      {/* ── Resumen: condiciones, totales y acción. Fijo a la derecha en escritorio. ── */}
      <aside aria-labelledby="quote-summary" className={`${card} flex flex-col gap-3 p-4 lg:sticky lg:top-4`}>
        <h2 id="quote-summary" className="text-sm font-semibold text-text-primary">Resumen</h2>
        <label className="flex flex-col gap-1">
          <span className={label}>Emite</span>
          <select value={senderCompanyId} onChange={(e) => setSenderCompanyId(e.target.value)} className={inputCls}>
            <option value="">Datos de la configuración</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>{c.name}{c.smtpHost ? "" : " (sin correo de envío)"}</option>
            ))}
          </select>
          {senderWithoutSmtp && <span className="text-xs text-warning">Sin correo de envío propio: se usará el general.</span>}
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex min-w-0 flex-col gap-1">
            <span className={label}>Moneda</span>
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputCls}>
              <option value="MXN">MXN</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
            </select>
          </label>
          <div className="flex min-w-0 flex-col gap-1">
            <span className={label}>Vigencia</span>
            <DatePicker value={validUntil} onChange={setValidUntil} placeholder="Sin fecha" />
          </div>
        </div>

        <dl className="flex flex-col gap-1.5 border-t border-line pt-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-text-secondary">Subtotal</dt>
            <dd className="font-medium tabular-nums">{fmt(totals.subtotal)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt>
              <label className="flex items-center gap-1.5 text-text-secondary">
                IVA
                <input
                  type="number" min="0" max="100" step="any" inputMode="decimal"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  aria-label="Tasa de impuesto (%)"
                  className={`${inputCls} w-16! px-2! text-right`}
                />
                %
              </label>
            </dt>
            <dd className="font-medium tabular-nums">{fmt(totals.taxAmount)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 pt-1">
            <dt className="font-semibold text-text-primary">Total</dt>
            <dd className="text-xl font-semibold tabular-nums text-text-primary">{fmt(totals.total)}</dd>
          </div>
        </dl>

        <div className="border-t border-line pt-2">
          <label data-check-ignore-tap className="flex min-h-11 cursor-pointer select-none items-center gap-2.5">
            <input type="checkbox" checked={splitPayment} onChange={(e) => setSplitPayment(e.target.checked)} className="size-4 min-h-0! min-w-0! rounded accent-action-ink" />
            <span className="text-sm font-medium text-text-primary">Cobrar en dos pagos</span>
          </label>
          {splitPayment && (
            <div className="flex flex-col gap-1.5 pb-1">
              <label className="flex items-center gap-2 text-sm text-text-secondary">
                Anticipo
                <input type="number" min="1" max="99" step="any" inputMode="decimal" value={depositPercent} onChange={(e) => setDepositPercent(e.target.value)} className={`${inputCls} w-16! px-2! text-right`} />
                %
              </label>
              {splitPreview ? (
                <p className="text-xs text-text-secondary">
                  {fmt(splitPreview.depositAmount)} al aceptar · {fmt(splitPreview.finalAmount)} al final. Se generan dos links de pago.
                </p>
              ) : (
                <p className="text-xs text-warning">Ingresa un porcentaje entre 1 y 99.</p>
              )}
            </div>
          )}
        </div>

        <div className="hidden flex-col gap-2 border-t border-line pt-3 lg:flex">
          <button type="submit" disabled={saving} className={`${btnPrimary} w-full`}>
            {saving ? "Guardando…" : mode === "edit" ? "Guardar cambios" : "Crear cotización"}
          </button>
          <button type="button" onClick={() => router.back()} className="min-h-10 rounded-control text-sm font-medium text-text-secondary hover:bg-nav-hover">
            Cancelar
          </button>
        </div>
      </aside>

      {/* Móvil y tableta: sin barra de navegación en esta pantalla; el pie fijo lleva el total y «Crear cotización». */}
      <div className="sticky bottom-0 z-10 -mx-4 flex items-center gap-3 border-t border-line bg-surface-elevated px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6 lg:hidden">
        <p className="flex min-w-0 flex-col leading-tight">
          <span className="text-xs text-text-secondary">Total</span>
          <span className="truncate text-base font-semibold tabular-nums text-text-primary">{fmt(totals.total)}</span>
        </p>
        <button type="submit" disabled={saving} className={`${btnPrimary} ml-auto min-h-12 flex-1 max-w-64`}>
          {saving ? "Guardando…" : mode === "edit" ? "Guardar cambios" : "Crear cotización"}
        </button>
      </div>
    </form>
  );
}
