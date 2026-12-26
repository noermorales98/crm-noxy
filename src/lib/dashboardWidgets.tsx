import Link from "next/link";
import { format, isToday, isTomorrow, formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import {
  UserMultipleIcon,
  Calendar01Icon,
  CalendarCheckIn01Icon,
  Task01Icon,
  MailsIcon,
  FolderKanbanIcon,
  DollarCircleIcon,
  Analytics01Icon,
  Money02Icon,
  LockIcon,
  BarChartIcon,
  Activity01Icon,
  Building04Icon,
  Invoice01Icon,
  MegaphoneIcon,
  Cancel01Icon,
  CheckmarkCircle01Icon,
  Clock01Icon,
  File01Icon,
} from "@hugeicons/core-free-icons";
import { KpiWidget } from "@/src/components/dashboard/KpiWidget";
import { SplitBar, WeekColumns } from "@/src/components/dashboard/MiniCharts";
import { WidgetCard } from "@/src/components/dashboard/WidgetCard";
import { DetailTrigger, type RowDetail } from "@/src/components/dashboard/DetailDialog";
import { DataList, EmptyState, type StatItem } from "@/src/components/ui";
import { pickStageRows, stageBarLabel, stageBarWidths } from "@/src/lib/dashboard-stages";
import { formatMoney, formatMoneyMap } from "@/src/lib/money-format";
import { summarizeClientWeek, weekDayCounts, weekDaysSummary, weekSummaryParts } from "@/src/lib/week-content";
import { contentTypeLabel } from "@/src/lib/content-client-colors";
import { publishStatusColor, publishStatusLabel } from "@/src/lib/content-publish";
import type { ContentPieceRow, DashboardData, DataKey, LostDealRow, QuoteRow } from "@/src/lib/dashboardData";
import type { Money } from "@/src/lib/deal-sales";
import { appointmentStatusLabel, campaignStatusLabel, paymentStatusLabel } from "@/src/lib/status-labels";

export type WidgetSize = "sm" | "md" | "lg";

export interface WidgetDefinition {
  id: string;
  label: string;
  category: string;
  icon: any;
  size: WidgetSize;
  dataKeys: DataKey[];
  /** "stat": el widget es una cifra y, en vista, se pinta dentro de la franja de cifras. */
  kind?: "stat";
  stat?: (data: DashboardData) => StatItem;
  render: (data: DashboardData) => React.ReactNode;
}

function shortDate(date: Date) {
  if (isToday(date)) return "Hoy";
  if (isTomorrow(date)) return "Mañana";
  return format(date, "dd MMM", { locale: es });
}

/** Colores de dato de Inicio: tonos con nombre (siguen el tema claro/oscuro desde globals.css), nunca hex escritos a mano. */
const tone = (name: string) => ({ iconBg: `var(--color-tone-${name}-soft)`, iconColor: `var(--color-tone-${name})` });
const KPI_TONE = {
  indigo: tone("indigo"),
  violet: tone("violet"),
  orange: tone("orange"),
  red: tone("red"),
  green: tone("green"),
  neutral: { iconBg: "var(--color-surface-sidebar)", iconColor: "var(--color-text-secondary)" },
};
const DOT = {
  green: "var(--color-dot-green)",
  orange: "var(--color-dot-orange)",
  amber: "var(--color-dot-amber)",
  red: "var(--color-dot-red)",
  blue: "var(--color-dot-blue)",
  neutral: "var(--color-text-secondary)",
};

const longDate = (date: Date) => format(date, "EEEE d 'de' MMMM yyyy", { locale: es });
const longDateTime = (date: Date) => format(date, "EEEE d 'de' MMMM, h:mm a", { locale: es });
const fullName = (c: { firstName: string; lastName?: string | null }) => `${c.firstName} ${c.lastName ?? ""}`.trim();

const QUOTE_STATUS_LABEL: Record<string, string> = {
  BORRADOR: "Borrador", ENVIADA: "Enviada", ACEPTADA: "Aceptada", PARCIAL: "Pago parcial", PAGADA: "Pagada", VENCIDA: "Vencida", RECHAZADA: "Rechazada",
};

function quoteDetail(q: QuoteRow): RowDetail {
  return {
    title: q.folio,
    subtitle: `${q.clientName}${q.clientCompany ? ` · ${q.clientCompany}` : ""}`,
    fields: [
      { label: "Estado", value: QUOTE_STATUS_LABEL[q.status] ?? q.status },
      { label: "Total", value: formatMoney(q.total, q.currency) },
      { label: "Saldo por cobrar", value: q.balance != null ? formatMoney(q.balance, q.currency) : null },
      { label: "Deal conectado", value: q.dealTitle ?? (q.status === "PAGADA" ? "Ninguno: esta venta no sale en el historial hasta conectarla" : "Ninguno") },
      { label: "Válida hasta", value: q.validUntil ? longDate(new Date(q.validUntil)) : null },
    ],
    href: `/cotizaciones/${q.folio}`,
    hrefLabel: "Abrir cotización",
  };
}

function lostDealDetail(d: LostDealRow): RowDetail {
  return {
    title: d.title,
    subtitle: d.contactName ?? undefined,
    fields: [
      { label: "Motivo de la pérdida", value: d.lostReason ?? "Sin motivo guardado (perdido antes de pedirlo)" },
      { label: "Se perdió", value: d.lostAt ? longDate(new Date(d.lostAt)) : null },
      { label: "Valor", value: d.value != null ? formatMoney(d.value, d.currency) : null },
    ],
    href: `/pipeline/${d.id}`,
    hrefLabel: "Abrir deal",
  };
}

function contentDetail(item: ContentPieceRow): RowDetail {
  const day = new Date(item.date);
  return {
    title: item.title || "Sin título",
    subtitle: item.clientName,
    fields: [
      { label: "Tipo", value: contentTypeLabel(item.type) },
      { label: "Estado", value: publishStatusLabel(item.publishStatus) },
      { label: "Día", value: longDate(new Date(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate())) },
      { label: "Hora", value: item.time },
      { label: "Gancho", value: item.hook },
      { label: "Nota del equipo", value: item.note },
    ],
    href: "/contenido/general",
    hrefLabel: "Abrir calendario",
  };
}

function contentDayLabel(iso: string) {
  const date = new Date(iso);
  return shortDate(new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function ContentPieceRows({ items, empty }: { items: ContentPieceRow[]; empty: string }) {
  return (
    <DataList
      rows={items}
      getKey={(item) => item.id}
      empty={<EmptyState title={empty} />}
      renderRow={(item) => (
    <ListRow
      dotColor={publishStatusColor(item.publishStatus)}
      title={item.title || "Sin título"}
      subtitle={`${item.clientName} · ${contentTypeLabel(item.type)} · ${publishStatusLabel(item.publishStatus)}`}
      right={item.time ? `${contentDayLabel(item.date)} ${item.time}` : contentDayLabel(item.date)}
      detail={contentDetail(item)}
    />
      )}
    />
  );
}

function ListRow({ dotColor, title, subtitle, right, detail }: { dotColor?: string; title: string; subtitle?: string; right?: string; detail?: RowDetail }) {
  const content = (
    <>
      {dotColor && <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-text-primary truncate">{title}</p>
        {subtitle && <p className="text-xs text-text-secondary truncate">{subtitle}</p>}
      </div>
      {right && <span className="text-xs text-text-secondary shrink-0">{right}</span>}
    </>
  );
  if (detail) return <DetailTrigger detail={detail}>{content}</DetailTrigger>;
  return <div className="flex min-w-0 flex-1 items-center gap-3">{content}</div>;
}

export const WIDGET_REGISTRY: WidgetDefinition[] = [
  {
    id: "contacts_total",
    label: "Contactos totales",
    category: "Contactos",
    icon: UserMultipleIcon,
    size: "sm",
    dataKeys: ["contactsCount"],
    kind: "stat",
    stat: (d) => ({ label: "Contactos registrados", value: String(d.contactsCount ?? 0), href: "/contacts" }),
    render: (d) => (
      <KpiWidget icon={UserMultipleIcon} {...KPI_TONE.indigo} value={String(d.contactsCount ?? 0)} label="Contactos registrados" href="/contacts" />
    ),
  },
  {
    id: "contacts_new",
    label: "Contactos nuevos del mes",
    category: "Contactos",
    icon: UserMultipleIcon,
    size: "sm",
    dataKeys: ["newContactsCount"],
    kind: "stat",
    stat: (d) => ({ label: "Contactos nuevos (mes)", value: String(d.newContactsCount ?? 0), href: "/contacts" }),
    render: (d) => (
      <KpiWidget icon={UserMultipleIcon} {...KPI_TONE.indigo} value={String(d.newContactsCount ?? 0)} label="Contactos nuevos (mes)" href="/contacts" />
    ),
  },
  {
    id: "appointments_upcoming",
    label: "Citas próximas (cifra)",
    category: "Citas",
    icon: CalendarCheckIn01Icon,
    size: "sm",
    dataKeys: ["upcomingAppointmentsCount"],
    kind: "stat",
    stat: (d) => ({ label: "Próximas citas", value: String(d.upcomingAppointmentsCount ?? 0), href: "/appointments" }),
    render: (d) => (
      <KpiWidget icon={CalendarCheckIn01Icon} {...KPI_TONE.violet} value={String(d.upcomingAppointmentsCount ?? 0)} label="Próximas citas" href="/appointments" />
    ),
  },
  {
    id: "tasks_pending",
    label: "Tareas pendientes (cifra)",
    category: "Tareas",
    icon: Task01Icon,
    size: "sm",
    dataKeys: ["pendingTasksCount"],
    kind: "stat",
    stat: (d) => ({ label: "Tareas pendientes", value: String(d.pendingTasksCount ?? 0), href: "/tasks" }),
    render: (d) => (
      <KpiWidget icon={Task01Icon} {...KPI_TONE.orange} value={String(d.pendingTasksCount ?? 0)} label="Tareas pendientes" href="/tasks" />
    ),
  },
  {
    id: "campaigns_active",
    label: "Campañas activas",
    category: "Campañas",
    icon: MailsIcon,
    size: "sm",
    dataKeys: ["campaignsCount"],
    kind: "stat",
    stat: (d) => ({ label: "Campañas activas", value: String(d.campaignsCount ?? 0), href: "/campaigns" }),
    render: (d) => (
      <KpiWidget icon={MailsIcon} {...KPI_TONE.red} value={String(d.campaignsCount ?? 0)} label="Campañas activas" href="/campaigns" />
    ),
  },
  {
    id: "projects_active",
    label: "Proyectos en curso",
    category: "Proyectos",
    icon: FolderKanbanIcon,
    size: "sm",
    dataKeys: ["projectsCount"],
    kind: "stat",
    stat: (d) => ({ label: "Proyectos en curso", value: String(d.projectsCount ?? 0), href: "/projects" }),
    render: (d) => (
      <KpiWidget icon={FolderKanbanIcon} {...KPI_TONE.green} value={String(d.projectsCount ?? 0)} label="Proyectos en curso" href="/projects" />
    ),
  },
  {
    id: "pipeline_value",
    label: "Pipeline activo",
    category: "Ventas",
    icon: DollarCircleIcon,
    size: "sm",
    dataKeys: ["pipelineByCurrency"],
    kind: "stat",
    stat: (d) => ({ label: "Pipeline activo", value: formatMoneyMap(d.pipelineByCurrency), href: "/pipeline" }),
    render: (d) => (
      <KpiWidget icon={DollarCircleIcon} {...KPI_TONE.indigo} value={formatMoneyMap(d.pipelineByCurrency)} label="Pipeline activo" href="/pipeline" />
    ),
  },
  {
    id: "closing_rate",
    label: "Tasa de cierre",
    category: "Ventas",
    icon: Analytics01Icon,
    size: "sm",
    dataKeys: ["monthSales"],
    kind: "stat",
    stat: (d) => ({ label: "Tasa de cierre (mes)", value: d.monthSales?.closingRate == null ? "—" : `${d.monthSales.closingRate}%`, href: "/pipeline/historial" }),
    render: (d) => (
      <KpiWidget icon={Analytics01Icon} {...KPI_TONE.green} value={d.monthSales?.closingRate == null ? "—" : `${d.monthSales.closingRate}%`} label="Tasa de cierre (mes)" href="/pipeline/historial" />
    ),
  },
  {
    id: "revenue_month",
    label: "Ingreso del mes",
    category: "Ventas",
    icon: DollarCircleIcon,
    size: "sm",
    dataKeys: ["monthSales"],
    kind: "stat",
    stat: (d) => ({ label: "Cobros recibidos (mes)", value: formatMoneyMap(d.monthSales?.paymentsReceived), href: "/pipeline/historial" }),
    render: (d) => (
      <KpiWidget icon={DollarCircleIcon} {...KPI_TONE.violet} value={formatMoneyMap(d.monthSales?.paymentsReceived)} label="Cobros recibidos (mes)" href="/pipeline/historial" />
    ),
  },
  {
    id: "payments_pending",
    label: "Pagos por cobrar",
    category: "Pagos",
    icon: Money02Icon,
    size: "sm",
    dataKeys: ["pendingPaymentsValue"],
    kind: "stat",
    stat: (d) => ({ label: "Pagos por cobrar", value: formatMoneyMap(d.pendingPaymentsValue), href: "/pipeline" }),
    render: (d) => (
      <KpiWidget icon={Money02Icon} {...KPI_TONE.orange} value={formatMoneyMap(d.pendingPaymentsValue)} label="Pagos por cobrar" href="/pipeline" />
    ),
  },
  {
    id: "followups_overdue",
    label: "Seguimientos vencidos (cifra)",
    category: "Ventas",
    icon: CalendarCheckIn01Icon,
    size: "sm",
    dataKeys: ["followUpCount"],
    kind: "stat",
    stat: (d) => {
      const count = d.followUpCount ?? 0;
      return { label: "Seguimientos vencidos", value: String(count), href: "/pipeline", ...(count > 0 && { flag: "Vencidos", alert: true }) };
    },
    render: (d) => {
      const count = d.followUpCount ?? 0;
      return (
        <KpiWidget
          icon={CalendarCheckIn01Icon}
          iconBg={(count > 0 ? KPI_TONE.red : KPI_TONE.neutral).iconBg}
          iconColor={(count > 0 ? KPI_TONE.red : KPI_TONE.neutral).iconColor}
          value={String(count)}
          label="Seguimientos vencidos"
          href="/pipeline"
          highlight={count > 0}
        />
      );
    },
  },
  {
    id: "vault_clients",
    label: "Clientes en Bóveda",
    category: "Bóveda",
    icon: LockIcon,
    size: "sm",
    dataKeys: ["vaultClientsCount"],
    kind: "stat",
    stat: (d) => ({ label: "Clientes en Bóveda", value: String(d.vaultClientsCount ?? 0), href: "/boveda" }),
    render: (d) => (
      <KpiWidget icon={LockIcon} {...KPI_TONE.green} value={String(d.vaultClientsCount ?? 0)} label="Clientes en Bóveda" href="/boveda" />
    ),
  },
  {
    id: "latest_leads_widget",
    label: "Últimos contactos (lista)",
    category: "Contactos",
    icon: UserMultipleIcon,
    size: "md",
    dataKeys: ["latestContacts"],
    render: (d) => {
      const contacts = d.latestContacts ?? [];
      return (
        <WidgetCard icon={UserMultipleIcon} title="Últimos contactos" href="/contacts">
          <DataList rows={contacts} getKey={(c) => c.id} renderRow={(c) => <ListRow title={`${c.firstName} ${c.lastName ?? ""}`} subtitle={c.email ?? "Sin email"} right={shortDate(new Date(c.createdAt))} detail={{ title: fullName(c), subtitle: c.email ?? undefined, fields: [{ label: "Correo", value: c.email }, { label: "Teléfono", value: c.phone }, { label: "Origen", value: c.source }, { label: "Registrado", value: longDate(new Date(c.createdAt)) }], href: `/contacts/${c.id}`, hrefLabel: "Abrir contacto" }} />} empty={<EmptyState title="No hay contactos registrados" />} />
        </WidgetCard>
      );
    },
  },
  {
    id: "upcoming_appointments_widget",
    label: "Próximas citas (lista)",
    category: "Citas",
    icon: Calendar01Icon,
    size: "md",
    dataKeys: ["upcomingAppointments"],
    render: (d) => {
      const appts = d.upcomingAppointments ?? [];
      return (
        <WidgetCard icon={Calendar01Icon} title="Próximas citas" href="/appointments">
          <DataList rows={appts} getKey={(a) => a.id} renderRow={(a) => <ListRow dotColor={a.appointmentType?.color ?? DOT.neutral} title={a.guestName} subtitle={a.title?.trim() || a.appointmentType?.name || "Cita"} right={shortDate(new Date(a.startTime))} detail={{ title: a.title?.trim() || a.appointmentType?.name || "Cita", subtitle: a.guestName, fields: [{ label: "Cuándo", value: `${longDateTime(new Date(a.startTime))} – ${format(new Date(a.endTime), "h:mm a", { locale: es })}` }, { label: "Tipo de cita", value: a.appointmentType?.name }, { label: "Correo", value: a.guestEmail }, { label: "Teléfono", value: a.guestPhone }, { label: "Estado", value: appointmentStatusLabel(a.status) }, { label: "Notas", value: a.notes }], href: `/appointments/${a.id}`, hrefLabel: "Abrir cita" }} />} empty={<EmptyState title="No hay citas próximas" />} />
        </WidgetCard>
      );
    },
  },
  {
    id: "pending_tasks_widget",
    label: "Tareas pendientes (lista)",
    category: "Tareas",
    icon: Task01Icon,
    size: "md",
    dataKeys: ["pendingTasks"],
    render: (d) => {
      const tasks = d.pendingTasks ?? [];
      return (
        <WidgetCard icon={Task01Icon} title="Tareas pendientes" href="/tasks">
          <DataList rows={tasks} getKey={(t) => t.id} renderRow={(t) => <ListRow
                dotColor={DOT.orange}
                title={t.title}
                right={t.dueDate ? formatDistanceToNow(new Date(t.dueDate), { addSuffix: true, locale: es }) : "Sin fecha"}
                detail={{ title: t.title, fields: [{ label: "Fecha límite", value: t.dueDate ? longDate(new Date(t.dueDate)) : "Sin fecha" }, { label: "Asignada a", value: t.assignedTo?.name }, { label: "Descripción", value: t.description }], href: "/tasks", hrefLabel: "Abrir tareas" }}
              />} empty={<EmptyState title="No hay tareas pendientes" />} />
        </WidgetCard>
      );
    },
  },
  {
    id: "deals_by_stage",
    label: "Deals por etapa",
    category: "Ventas",
    icon: BarChartIcon,
    size: "md",
    dataKeys: ["dealsByStage"],
    render: (d) => {
      // Solo las etapas con deals; si hay menos de 5, se completan con las siguientes hasta tener 5 filas.
      const stages = pickStageRows(d.dealsByStage ?? []);
      const widths = stageBarWidths(stages);
      return (
        <WidgetCard icon={BarChartIcon} title="Deals por etapa" href="/pipeline">
          {stages.length > 0 ? (
            <div className="flex flex-col gap-3 px-3.5 py-3 sm:px-5 sm:py-4">
              <p className="text-xs text-text-secondary">{stageBarLabel(stages)}</p>
              {stages.map((s, i) => (
                <div key={s.stageId}>
                  <div className="mb-1 flex items-baseline gap-2 text-xs">
                    <span className="min-w-0 truncate font-medium text-text-primary">{s.name}</span>
                    <span className="font-semibold tabular-nums text-text-primary">{s.count}<span className="sr-only"> deals</span></span>
                    <span className="ml-auto text-right tabular-nums text-text-secondary">{formatMoneyMap(s.value)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-line overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${widths[i]}%`, backgroundColor: s.color }} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="No hay etapas configuradas" />
          )}
        </WidgetCard>
      );
    },
  },
  {
    id: "latest_campaigns_widget",
    label: "Últimas campañas (lista)",
    category: "Campañas",
    icon: MailsIcon,
    size: "md",
    dataKeys: ["latestCampaigns"],
    render: (d) => {
      const campaigns = d.latestCampaigns ?? [];
      return (
        <WidgetCard icon={MailsIcon} title="Últimas campañas" href="/campaigns">
          <DataList rows={campaigns} getKey={(c) => c.id} renderRow={(c) => <ListRow title={c.subject} subtitle={campaignStatusLabel(c.status)} right={shortDate(new Date(c.createdAt))} detail={{ title: c.subject, fields: [{ label: "Estado", value: campaignStatusLabel(c.status) }, { label: "Creada", value: longDate(new Date(c.createdAt)) }], href: "/campaigns", hrefLabel: "Abrir campañas" }} />} empty={<EmptyState title="No hay campañas creadas" />} />
        </WidgetCard>
      );
    },
  },
  {
    id: "recent_projects_widget",
    label: "Proyectos recientes (lista)",
    category: "Proyectos",
    icon: FolderKanbanIcon,
    size: "md",
    dataKeys: ["recentProjects"],
    render: (d) => {
      const projects = d.recentProjects ?? [];
      return (
        <WidgetCard icon={FolderKanbanIcon} title="Proyectos recientes" href="/projects">
          <DataList rows={projects} getKey={(p) => p.id} renderRow={(p) => <ListRow title={p.name} subtitle={p.description ?? undefined} right={shortDate(new Date(p.createdAt))} detail={{ title: p.name, fields: [{ label: "Descripción", value: p.description }, { label: "Creado", value: longDate(new Date(p.createdAt)) }], href: `/projects/${p.id}`, hrefLabel: "Abrir proyecto" }} />} empty={<EmptyState title="No hay proyectos creados" />} />
        </WidgetCard>
      );
    },
  },
  {
    id: "recent_payments_widget",
    label: "Pagos recientes (lista)",
    category: "Pagos",
    icon: Money02Icon,
    size: "md",
    dataKeys: ["recentPayments"],
    render: (d) => {
      const payments = d.recentPayments ?? [];
      return (
        <WidgetCard icon={Money02Icon} title="Pagos recientes" href="/pipeline">
          <DataList rows={payments} getKey={(p) => p.id} renderRow={(p) => <ListRow
                dotColor={p.status === "RECIBIDO" ? DOT.green : p.status === "CANCELADO" ? DOT.neutral : DOT.orange}
                title={p.label}
                subtitle={paymentStatusLabel(p.status)}
                right={formatMoney(p.amount, p.currency)}
                detail={{ title: p.label, subtitle: p.source === "client" ? "Cliente recurrente" : "Pago de un deal", fields: [{ label: "Monto", value: formatMoney(p.amount, p.currency) }, { label: "Estado", value: paymentStatusLabel(p.status) }, { label: "Registrado", value: longDate(new Date(p.createdAt)) }, { label: "Recibido", value: p.receivedAt ? longDate(new Date(p.receivedAt)) : null }], href: p.source === "client" ? "/pipeline/clientes" : "/pipeline", hrefLabel: "Abrir pipeline" }}
              />} empty={<EmptyState title="No hay pagos registrados" />} />
        </WidgetCard>
      );
    },
  },
  {
    id: "followups_overdue_list",
    label: "Seguimientos vencidos (lista)",
    category: "Ventas",
    icon: CalendarCheckIn01Icon,
    size: "md",
    dataKeys: ["followUpDeals"],
    render: (d) => {
      const deals = d.followUpDeals ?? [];
      return (
        <WidgetCard icon={CalendarCheckIn01Icon} title="Seguimientos vencidos" href="/pipeline">
          <DataList rows={deals} getKey={(f) => f.id} renderRow={(f) => <ListRow
                dotColor={DOT.red}
                title={f.title}
                subtitle={f.contact ? `${f.contact.firstName} ${f.contact.lastName ?? ""}` : undefined}
                right={new Date(f.followUpAt).toLocaleDateString("es-MX", { day: "2-digit", month: "short" })}
                detail={{ title: f.title, subtitle: f.contact ? fullName(f.contact) : undefined, fields: [{ label: "Seguimiento pendiente desde", value: longDate(new Date(f.followUpAt)) }], href: `/pipeline/${f.id}`, hrefLabel: "Abrir deal" }}
              />} empty={<EmptyState title="No hay seguimientos vencidos" />} />
        </WidgetCard>
      );
    },
  },
  {
    id: "recent_activity",
    label: "Actividad reciente",
    category: "Ventas",
    icon: Activity01Icon,
    size: "lg",
    dataKeys: ["recentActivity"],
    render: (d) => {
      const activity = d.recentActivity ?? [];
      return (
        <WidgetCard icon={Activity01Icon} title="Actividad reciente" href="/pipeline">
          <DataList rows={activity} getKey={(a) => a.id} renderRow={(a) => <ListRow
                title={a.description}
                subtitle={`${a.deal?.title ?? ""}${a.createdBy?.name ? ` · ${a.createdBy.name}` : ""}`}
                right={formatDistanceToNow(new Date(a.createdAt), { addSuffix: true, locale: es })}
                detail={{ title: a.description, subtitle: a.deal?.title, fields: [{ label: "Hecho por", value: a.createdBy?.name }, { label: "Cuándo", value: longDateTime(new Date(a.createdAt)) }], href: "/pipeline", hrefLabel: "Abrir pipeline" }}
              />} empty={<EmptyState title="No hay actividad reciente" />} />
        </WidgetCard>
      );
    },
  },
  {
    id: "client_mrr",
    label: "Ingreso recurrente mensual (MRR)",
    category: "Pagos",
    icon: Money02Icon,
    size: "sm",
    dataKeys: ["clientPaymentStats"],
    kind: "stat",
    stat: (d) => ({ label: "Ingreso recurrente", value: formatMoneyMap(d.clientPaymentStats?.mrr), href: "/pipeline/clientes" }),
    render: (d) => (
      <KpiWidget icon={Money02Icon} {...KPI_TONE.green} value={formatMoneyMap(d.clientPaymentStats?.mrr)} label="Ingreso recurrente" href="/pipeline/clientes" />
    ),
  },
  {
    id: "client_payments_pending",
    label: "Clientes con pago pendiente",
    category: "Pagos",
    icon: Money02Icon,
    size: "sm",
    dataKeys: ["clientPaymentStats"],
    kind: "stat",
    stat: (d) => {
      const count = d.clientPaymentStats?.pendingCount ?? 0;
      return { label: "Clientes con pago pendiente", value: String(count), href: "/pipeline/clientes", ...(count > 0 && { flag: "Pendiente", alert: true }) };
    },
    render: (d) => {
      const count = d.clientPaymentStats?.pendingCount ?? 0;
      return (
        <KpiWidget
          icon={Money02Icon}
          iconBg={(count > 0 ? KPI_TONE.orange : KPI_TONE.neutral).iconBg}
          iconColor={(count > 0 ? KPI_TONE.orange : KPI_TONE.neutral).iconColor}
          value={String(count)}
          label="Clientes con pago pendiente"
          href="/pipeline/clientes"
          highlight={count > 0}
        />
      );
    },
  },
  {
    id: "client_payments_list",
    label: "Pagos de clientes (mes actual)",
    category: "Pagos",
    icon: Money02Icon,
    size: "md",
    dataKeys: ["clientPaymentsList", "clientPaymentStats"],
    render: (d) => {
      const rows = d.clientPaymentsList ?? [];
      // La lista trae solo los primeros clientes: la barra usa los totales de todos, los mismos que la cifra «Clientes con pago pendiente».
      const pending = d.clientPaymentStats?.pendingCount ?? 0;
      const paid = Math.max(0, (d.clientPaymentStats?.activeCount ?? 0) - pending);
      return (
        <WidgetCard icon={Money02Icon} title="Pagos de clientes" href="/pipeline/clientes">
          <SplitBar
            summary={`Mensualidades de este mes: ${paid} pagadas y ${pending} pendientes`}
            parts={[
              { label: "pagadas", value: paid, className: "bg-dot-green" },
              { label: "pendientes", value: pending, className: "bg-dot-amber" },
            ]}
          />
          <DataList rows={rows} getKey={(c) => c.id} renderRow={(c) => <ListRow
                dotColor={c.isPaid ? DOT.green : DOT.amber}
                title={c.name}
                subtitle={`Día ${c.billingDay} · ${c.isPaid ? "Pagado" : "Pendiente"}`}
                right={formatMoney(c.monthlyFee, c.currency)}
                detail={{ title: c.name, subtitle: c.isPaid ? "Pagado este mes" : "Pago pendiente este mes", fields: [{ label: "Mensualidad", value: formatMoney(c.monthlyFee, c.currency) }, { label: "Día de cobro", value: `Día ${c.billingDay} de cada mes` }, { label: "Recibido", value: c.receivedAt ? longDate(new Date(c.receivedAt)) : null }], href: "/pipeline/clientes", hrefLabel: "Abrir clientes" }}
              />} empty={<EmptyState title="No hay clientes recurrentes activos" />} />
        </WidgetCard>
      );
    },
  },
  {
    id: "google_calendar_events",
    label: "Próximos eventos (Google Calendar)",
    category: "Citas",
    icon: Calendar01Icon,
    size: "md",
    dataKeys: ["googleCalendar"],
    render: (d) => {
      const cal = d.googleCalendar;
      const events = cal?.events ?? [];
      return (
        <WidgetCard icon={Calendar01Icon} title="Agenda de Google" href="/appointments">
          {!cal?.connected ? (
            <EmptyState title="Conecta tu Google Calendar en Ajustes para ver tus próximos eventos" />
          ) : cal?.unavailable ? (
            <EmptyState title="Google Calendar no respondió a tiempo" body="Recarga Inicio para volver a intentarlo." />
          ) : (
            <DataList
              rows={events}
              getKey={(e) => e.id}
              renderRow={(e) => (
                <ListRow
                  title={e.summary}
                  subtitle={e.location ?? undefined}
                  right={`${shortDate(new Date(e.start))} ${format(new Date(e.start), "h:mm a", { locale: es })}`}
                  detail={{
                    title: e.summary,
                    fields: [
                      { label: "Cuándo", value: `${longDateTime(new Date(e.start))} – ${format(new Date(e.end), "h:mm a", { locale: es })}` },
                      { label: "Lugar", value: e.location },
                      { label: "Descripción", value: e.description },
                    ],
                    href: "/appointments",
                    hrefLabel: "Abrir citas",
                    external: e.htmlLink ? { href: e.htmlLink, label: "Abrir en Google Calendar" } : undefined,
                  }}
                />
              )}
              empty={<EmptyState title="No hay eventos próximos" />}
            />
          )}
        </WidgetCard>
      );
    },
  },
  {
    id: "companies_total",
    label: "Empresas",
    category: "Empresas",
    icon: Building04Icon,
    size: "sm",
    dataKeys: ["companiesCount"],
    kind: "stat",
    stat: (d) => ({ label: "Empresas", value: String(d.companiesCount ?? 0), href: "/companies" }),
    render: (d) => (
      <KpiWidget icon={Building04Icon} {...KPI_TONE.indigo} value={String(d.companiesCount ?? 0)} label="Empresas" href="/companies" />
    ),
  },
  {
    id: "open_quotes",
    label: "Cotizaciones abiertas",
    category: "Cotizaciones",
    icon: Invoice01Icon,
    size: "sm",
    dataKeys: ["openQuotesCount"],
    kind: "stat",
    stat: (d) => ({ label: "Cotizaciones abiertas", value: String(d.openQuotesCount ?? 0), href: "/cotizaciones" }),
    render: (d) => (
      <KpiWidget icon={Invoice01Icon} {...KPI_TONE.orange} value={String(d.openQuotesCount ?? 0)} label="Cotizaciones abiertas" href="/cotizaciones" />
    ),
  },
  {
    id: "content_calendars_active",
    label: "Calendarios activos",
    category: "Calendarios",
    icon: MegaphoneIcon,
    size: "sm",
    dataKeys: ["contentCalendarsCount"],
    kind: "stat",
    stat: (d) => ({ label: "Calendarios activos", value: String(d.contentCalendarsCount ?? 0), href: "/contenido" }),
    render: (d) => (
      <KpiWidget icon={MegaphoneIcon} {...KPI_TONE.indigo} value={String(d.contentCalendarsCount ?? 0)} label="Calendarios activos" href="/contenido" />
    ),
  },
  {
    id: "content_due_today",
    label: "Piezas de hoy",
    category: "Calendarios",
    icon: Calendar01Icon,
    size: "sm",
    dataKeys: ["contentDueTodayCount"],
    kind: "stat",
    stat: (d) => ({ label: "Piezas de hoy", value: String(d.contentDueTodayCount ?? 0), href: "/contenido/general" }),
    render: (d) => (
      <KpiWidget icon={Calendar01Icon} {...KPI_TONE.violet} value={String(d.contentDueTodayCount ?? 0)} label="Piezas de hoy" href="/contenido/general" />
    ),
  },
  {
    id: "content_pending_month",
    label: "Pendientes del mes",
    category: "Calendarios",
    icon: CalendarCheckIn01Icon,
    size: "sm",
    dataKeys: ["contentPendingMonthCount"],
    kind: "stat",
    stat: (d) => ({ label: "Pendientes del mes", value: String(d.contentPendingMonthCount ?? 0), href: "/contenido/general" }),
    render: (d) => (
      <KpiWidget icon={CalendarCheckIn01Icon} {...KPI_TONE.orange} value={String(d.contentPendingMonthCount ?? 0)} label="Pendientes del mes" href="/contenido/general" />
    ),
  },
  {
    id: "content_upcoming",
    label: "Próximas piezas",
    category: "Calendarios",
    icon: Calendar01Icon,
    size: "md",
    dataKeys: ["contentUpcoming"],
    render: (d) => (
      <WidgetCard icon={Calendar01Icon} title="Próximas piezas" href="/contenido/general">
        <ContentPieceRows items={d.contentUpcoming ?? []} empty="No hay piezas en los próximos 7 días" />
      </WidgetCard>
    ),
  },
  {
    id: "week_content",
    label: "Publicaciones de la semana",
    category: "Calendarios",
    icon: Calendar01Icon,
    size: "md",
    dataKeys: ["weekContent"],
    render: (d) => {
      const days = weekDayCounts(d.weekContent?.clients ?? [], d.weekContent?.today ?? "");
      return (
      <WidgetCard icon={Calendar01Icon} title="Publicaciones de la semana" href="/contenido/general">
        <WeekColumns days={days} summary={weekDaysSummary(days)} />
        <DataList
          rows={d.weekContent?.clients ?? []}
          getKey={(client) => client.clientId}
          empty={<EmptyState title="No hay publicaciones esta semana" />}
          renderRow={(client) => {
            const summary = summarizeClientWeek(client.items, d.weekContent?.today ?? "");
            const parts = weekSummaryParts(summary);
            return (
              <Link href={`/contenido/${client.clientId}`} className="flex min-h-11 lg:min-h-10 min-w-0 flex-1 items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-text-primary truncate">{client.name}</p>
                  <p className="text-xs text-text-secondary truncate">{client.items.map((item) => item.title || "Sin título").join(" · ")}</p>
                </div>
                <span className="shrink-0 text-xs text-text-secondary">
                  {parts.map((part, index) => (
                    <span key={part.text}>
                      {index > 0 ? " · " : ""}
                      <span className={part.tone === "danger" ? "font-medium text-danger" : undefined}>{part.text}</span>
                    </span>
                  ))}
                </span>
              </Link>
            );
          }}
        />
      </WidgetCard>
      );
    },
  },
  {
    id: "content_in_editing",
    label: "En edición",
    category: "Calendarios",
    icon: MegaphoneIcon,
    size: "md",
    dataKeys: ["contentInEditing"],
    render: (d) => (
      <WidgetCard icon={MegaphoneIcon} title="En edición" href="/contenido/general">
        <ContentPieceRows items={d.contentInEditing ?? []} empty="No hay piezas en edición" />
      </WidgetCard>
    ),
  },
  {
    id: "sales_won_month",
    label: "Ventas ganadas del mes",
    category: "Ventas",
    icon: CheckmarkCircle01Icon,
    size: "sm",
    dataKeys: ["monthSales"],
    kind: "stat",
    stat: (d) => {
      const inProgress = d.monthSales?.inProgress.count ?? 0;
      return {
        label: inProgress > 0 ? `Ventas ganadas (${inProgress} a mitad de proceso)` : "Ventas ganadas (mes)",
        value: String(d.monthSales?.won.count ?? 0),
        href: "/pipeline/historial",
      };
    },
    render: (d) => {
      const sales = d.monthSales;
      const inProgress = sales?.inProgress.count ?? 0;
      return (
        <KpiWidget
          icon={CheckmarkCircle01Icon}
          {...KPI_TONE.green}
          value={String(sales?.won.count ?? 0)}
          label={inProgress > 0 ? `Ventas ganadas (${inProgress} a mitad de proceso)` : "Ventas ganadas (mes)"}
          href="/pipeline/historial"
        />
      );
    },
  },
  {
    id: "sales_lost_month",
    label: "Perdidos del mes",
    category: "Ventas",
    icon: Cancel01Icon,
    size: "sm",
    dataKeys: ["monthSales"],
    kind: "stat",
    stat: (d) => ({ label: "Perdidos (mes)", value: String(d.monthSales?.lost.count ?? 0), href: "/pipeline/historial" }),
    render: (d) => (
      <KpiWidget icon={Cancel01Icon} {...KPI_TONE.red} value={String(d.monthSales?.lost.count ?? 0)} label="Perdidos (mes)" href="/pipeline/historial" />
    ),
  },
  {
    id: "sales_month_summary",
    label: "Cierre del mes",
    category: "Ventas",
    icon: Analytics01Icon,
    size: "md",
    dataKeys: ["monthSales"],
    render: (d) => {
      const sales = d.monthSales;
      const [year, month] = (sales?.month ?? "").split("-").map(Number);
      const monthName = year ? format(new Date(year, month - 1, 1), "LLLL yyyy", { locale: es }) : "este mes";
      const rows: { label: string; value: string }[] = [
        { label: "Ventas ganadas", value: `${sales?.won.count ?? 0} · ${formatMoneyMap(sales?.won.byCurrency)}` },
        { label: "Perdidos", value: String(sales?.lost.count ?? 0) },
        { label: "Tasa de cierre", value: sales?.closingRate == null ? "Sin cierres" : `${sales.closingRate}%` },
        { label: "Cobros recibidos", value: formatMoneyMap(sales?.paymentsReceived) },
      ];
      const pending = sales?.inProgress.count ?? 0;
      return (
        <WidgetCard icon={Analytics01Icon} title={`Cierre de ${monthName}`} href="/pipeline/historial">
          <SplitBar
            summary={`Cierres del mes: ${sales?.won.count ?? 0} ganadas y ${sales?.lost.count ?? 0} perdidas`}
            parts={[
              { label: "ganadas", value: sales?.won.count ?? 0, className: "bg-dot-green" },
              { label: "perdidas", value: sales?.lost.count ?? 0, className: "bg-dot-red" },
            ]}
          />
          <dl className="flex flex-col divide-y divide-line">
            {rows.map((row) => (
              <div key={row.label} className="flex items-baseline justify-between gap-3 px-4 py-2.5 sm:px-5">
                <dt className="text-xs font-semibold text-text-secondary">{row.label}</dt>
                <dd className="min-w-0 text-right text-sm font-medium tabular-nums text-text-primary">{row.value}</dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-line px-4 py-2.5 text-xs text-text-secondary sm:px-5">
            {pending > 0
              ? `${pending === 1 ? "1 venta ganada sigue" : `${pending} ventas ganadas siguen`} a mitad de proceso (${formatMoneyMap(sales?.inProgress.byCurrency)}): ya cuenta${pending === 1 ? "" : "n"}, pero aún falta cobrar o terminar.`
              : "Mes en curso: las cifras se actualizan en vivo."}
          </p>
        </WidgetCard>
      );
    },
  },
  {
    id: "sales_in_progress",
    label: "Ventas a mitad de proceso",
    category: "Ventas",
    icon: Clock01Icon,
    size: "md",
    dataKeys: ["monthSales"],
    render: (d) => {
      const deals = d.monthSales?.inProgress.deals ?? [];
      return (
        <WidgetCard icon={Clock01Icon} title="Ventas a mitad de proceso" href="/pipeline/historial">
          <DataList
            rows={deals}
            getKey={(deal) => deal.id}
            renderRow={(deal) => (
              <ListRow
                dotColor={DOT.amber}
                title={deal.title}
                subtitle={deal.reason}
                right={formatMoney(deal.amount, deal.currency)}
                detail={{ title: deal.title, subtitle: "Venta ganada que aún no termina", fields: [{ label: "Monto", value: formatMoney(deal.amount, deal.currency) }, { label: "Qué falta", value: deal.reason }], href: `/pipeline/${deal.id}`, hrefLabel: "Abrir deal" }}
              />
            )}
            empty={<EmptyState title="Ninguna venta del mes está a medias" />}
          />
        </WidgetCard>
      );
    },
  },
  {
    id: "lost_reasons_list",
    label: "Deals perdidos y su motivo",
    category: "Ventas",
    icon: Cancel01Icon,
    size: "md",
    dataKeys: ["lostDealsRecent"],
    render: (d) => (
      <WidgetCard icon={Cancel01Icon} title="Perdidos recientes" href="/pipeline/historial">
        <DataList
          rows={d.lostDealsRecent ?? []}
          getKey={(deal) => deal.id}
          renderRow={(deal) => (
            <ListRow
              dotColor={DOT.red}
              title={deal.title}
              subtitle={deal.lostReason ?? "Sin motivo guardado"}
              right={deal.lostAt ? shortDate(new Date(deal.lostAt)) : undefined}
              detail={lostDealDetail(deal)}
            />
          )}
          empty={<EmptyState title="No hay deals perdidos" />}
        />
      </WidgetCard>
    ),
  },
  {
    id: "quotes_unlinked_paid",
    label: "Cotizaciones pagadas sin deal",
    category: "Cotizaciones",
    icon: File01Icon,
    size: "sm",
    dataKeys: ["unlinkedPaidQuotes"],
    kind: "stat",
    stat: (d) => {
      const count = d.unlinkedPaidQuotes?.count ?? 0;
      return { label: "Pagadas sin deal (no salen en el historial)", value: String(count), href: "/cotizaciones", ...(count > 0 && { flag: "Por conectar", alert: true }) };
    },
    render: (d) => {
      const count = d.unlinkedPaidQuotes?.count ?? 0;
      return (
        <KpiWidget
          icon={File01Icon}
          iconBg={(count > 0 ? KPI_TONE.orange : KPI_TONE.green).iconBg}
          iconColor={(count > 0 ? KPI_TONE.orange : KPI_TONE.green).iconColor}
          value={String(count)}
          label="Pagadas sin deal (no salen en el historial)"
          href="/cotizaciones"
          highlight={count > 0}
        />
      );
    },
  },
  {
    id: "quotes_unlinked_paid_list",
    label: "Cotizaciones pagadas por conectar (lista)",
    category: "Cotizaciones",
    icon: File01Icon,
    size: "md",
    dataKeys: ["unlinkedPaidQuotes"],
    render: (d) => (
      <WidgetCard icon={File01Icon} title="Pagadas sin deal" href="/cotizaciones">
        <DataList
          rows={d.unlinkedPaidQuotes?.rows ?? []}
          getKey={(q) => q.id}
          renderRow={(q) => <ListRow dotColor={DOT.orange} title={q.folio} subtitle={`${q.clientName} · conéctala a un deal`} right={formatMoney(q.total, q.currency)} detail={quoteDetail(q)} />}
          empty={<EmptyState title="Todas las cotizaciones pagadas ya tienen deal" />}
        />
      </WidgetCard>
    ),
  },
  {
    id: "quotes_balance_due",
    label: "Saldos por cobrar (cotizaciones)",
    category: "Cotizaciones",
    icon: Money02Icon,
    size: "md",
    dataKeys: ["partialQuotes"],
    render: (d) => (
      <WidgetCard icon={Money02Icon} title="Saldos por cobrar" href="/cotizaciones">
        <DataList
          rows={d.partialQuotes ?? []}
          getKey={(q) => q.id}
          renderRow={(q) => (
            <ListRow
              dotColor={DOT.amber}
              title={q.folio}
              subtitle={`${q.clientName} · anticipo pagado`}
              right={q.balance != null ? formatMoney(q.balance, q.currency) : formatMoney(q.total, q.currency)}
              detail={quoteDetail(q)}
            />
          )}
          empty={<EmptyState title="No hay saldos pendientes en cotizaciones" />}
        />
      </WidgetCard>
    ),
  },
  {
    id: "open_quotes_list",
    label: "Cotizaciones abiertas (lista)",
    category: "Cotizaciones",
    icon: Invoice01Icon,
    size: "md",
    dataKeys: ["openQuotesList"],
    render: (d) => (
      <WidgetCard icon={Invoice01Icon} title="Cotizaciones abiertas" href="/cotizaciones">
        <DataList
          rows={d.openQuotesList ?? []}
          getKey={(q) => q.id}
          renderRow={(q) => (
            <ListRow
              title={q.folio}
              subtitle={`${q.clientName} · ${QUOTE_STATUS_LABEL[q.status] ?? q.status}`}
              right={formatMoney(q.total, q.currency)}
              detail={quoteDetail(q)}
            />
          )}
          empty={<EmptyState title="No hay cotizaciones abiertas" />}
        />
      </WidgetCard>
    ),
  },
];

export const WIDGET_MAP: Record<string, WidgetDefinition> = Object.fromEntries(WIDGET_REGISTRY.map((w) => [w.id, w]));

export const DEFAULT_WIDGETS: string[] = [
  "contacts_total",
  "appointments_upcoming",
  "tasks_pending",
  "campaigns_active",
  "projects_active",
  "pipeline_value",
  "closing_rate",
  "revenue_month",
  "sales_month_summary",
  "followups_overdue",
  "google_calendar_events",
  "client_mrr",
  "client_payments_pending",
  "followups_overdue_list",
  "client_payments_list",
];

// Literales completos para que Tailwind los vea.
const BASE_COL: Record<number, string> = { 1: "col-span-1", 2: "col-span-2" };
const XL_COL: Record<number, string> = { 2: "xl:col-span-2", 3: "xl:col-span-3", 6: "xl:col-span-6" };
/** Rejilla de widgets: 2 columnas, y 6 desde xl. La comparten la lectura y la edición. */
export const WIDGET_GRID = "grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-6";

/** Clases de columna de una tarjeta según `widgetSpans`: la fila llena en 2 columnas y en 6 desde xl (F24). */
export function widgetSpanClass(base: number, xl: number): string {
  return `${BASE_COL[base] ?? "col-span-1"} ${XL_COL[xl] ?? "xl:col-span-6"}`;
}

export function widgetSizeClass(size: WidgetSize) {
  switch (size) {
    case "sm":
      return "col-span-1";
    case "md":
      return "col-span-2";
    case "lg":
      return "col-span-2 xl:col-span-6";
  }
}
