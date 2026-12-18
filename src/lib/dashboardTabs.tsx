import { format, isToday, isTomorrow, formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  UserMultipleIcon,
  Calendar01Icon,
  Task01Icon,
  Clock01Icon,
  DollarCircleIcon,
  Money02Icon,
  FolderKanbanIcon,
} from "@hugeicons/core-free-icons";
import { EmptyState } from "@/src/components/ui";
import { formatMoney } from "@/src/lib/money-format";
import type { DashboardData, DataKey } from "@/src/lib/dashboardData";
import { paymentStatusLabel } from "@/src/lib/status-labels";

export interface TabDefinition {
  id: string;
  label: string;
  icon: any;
  href: string;
  dataKey: DataKey;
  count: (data: DashboardData) => number;
  render: (data: DashboardData) => React.ReactNode;
}

function formatDate(date: Date) {
  if (isToday(date)) return "Hoy, " + format(date, "h:mm a", { locale: es });
  if (isTomorrow(date)) return "Mañana, " + format(date, "h:mm a", { locale: es });
  return format(date, "dd MMM, h:mm a", { locale: es });
}

function formatShortDate(date: Date) {
  if (isToday(date)) return "Hoy";
  if (isTomorrow(date)) return "Mañana";
  return format(date, "dd MMM", { locale: es });
}

const COL_SPAN_CLASS: Record<number, string> = {
  2: "col-span-2",
  3: "col-span-3",
  4: "col-span-4",
  5: "col-span-5",
  7: "col-span-7",
};

function TableHeader({ columns }: { columns: { label: string; span: number }[] }) {
  return (
    <div className="grid grid-cols-12 px-4 sm:px-6 py-3 bg-surface-sidebar/60 border-b border-line">
      {columns.map((c) => (
        <span key={c.label} className={`${COL_SPAN_CLASS[c.span]} text-xs font-semibold text-text-secondary`}>
          {c.label}
        </span>
      ))}
    </div>
  );
}

function Badge({ text, color }: { text: string; color: "green" | "blue" | "orange" | "gray" }) {
  const colors = {
    green: "bg-success-soft text-success border-success/20",
    blue: "bg-tone-blue-soft text-tone-blue border-tone-blue/20",
    orange: "bg-warning-soft text-warning border-warning/20",
    gray: "bg-surface-sidebar text-text-secondary border-line",
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-bold border  ${colors[color]}`}>
      {text}
    </span>
  );
}

export const TAB_REGISTRY: TabDefinition[] = [
  {
    id: "latest_leads",
    label: "Últimos contactos",
    icon: UserMultipleIcon,
    href: "/contacts",
    dataKey: "latestContacts",
    count: (d) => d.latestContacts?.length ?? 0,
    render: (d) => {
      const contacts = d.latestContacts ?? [];
      return (
        <div>
          <TableHeader columns={[{ label: "Fecha", span: 2 }, { label: "Nombre", span: 3 }, { label: "Email", span: 5 }, { label: "Estado", span: 2 }]} />
          {contacts.length > 0 ? (
            contacts.map((contact, i) => (
              <div key={contact.id} className={`grid grid-cols-12 px-4 sm:px-6 py-3.5 items-center hover:bg-surface-sidebar/50 transition-colors ${i < contacts.length - 1 ? "border-b border-line" : ""}`}>
                <div className="col-span-2 flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-tone-green shrink-0" />
                  <span className="text-xs text-text-secondary tabular-nums">{formatShortDate(new Date(contact.createdAt))}</span>
                </div>
                <span className="col-span-3 text-sm font-medium text-text-primary truncate pr-3">{contact.firstName} {contact.lastName || ""}</span>
                <span className="col-span-5 text-sm text-text-secondary truncate pr-3">{contact.email || "Sin email"}</span>
                <span className="col-span-2"><Badge text="ACTIVO" color="green" /></span>
              </div>
            ))
          ) : (
            <EmptyState title="No hay contactos registrados" />
          )}
        </div>
      );
    },
  },
  {
    id: "upcoming_appointments_list",
    label: "Próximas Citas",
    icon: Calendar01Icon,
    href: "/appointments",
    dataKey: "upcomingAppointments",
    count: (d) => d.upcomingAppointments?.length ?? 0,
    render: (d) => {
      const appointments = d.upcomingAppointments ?? [];
      return (
        <div>
          <TableHeader columns={[{ label: "Fecha", span: 3 }, { label: "Nombre", span: 4 }, { label: "Tipo", span: 3 }, { label: "Estado", span: 2 }]} />
          {appointments.length > 0 ? (
            appointments.map((appt, i) => (
              <div key={appt.id} className={`grid grid-cols-12 px-4 sm:px-6 py-3.5 items-center hover:bg-surface-sidebar/50 transition-colors ${i < appointments.length - 1 ? "border-b border-line" : ""}`}>
                <div className="col-span-3 flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: appt.appointmentType?.color ?? "var(--color-text-secondary)" }} />
                  <span className="text-xs text-text-secondary tabular-nums flex items-center gap-1">
                    <HugeiconsIcon icon={Clock01Icon} size={11} color="var(--color-text-secondary)" />
                    {formatDate(new Date(appt.startTime))}
                  </span>
                </div>
                <span className="col-span-4 text-sm font-medium text-text-primary truncate pr-3">{appt.guestName}</span>
                <span className="col-span-3 text-sm text-text-secondary truncate pr-3">{appt.title?.trim() || appt.appointmentType?.name || "Cita"}</span>
                <span className="col-span-2"><Badge text="CITA" color="blue" /></span>
              </div>
            ))
          ) : (
            <EmptyState title="No hay citas próximas" />
          )}
        </div>
      );
    },
  },
  {
    id: "pending_tasks_list",
    label: "Tareas Pendientes",
    icon: Task01Icon,
    href: "/tasks",
    dataKey: "pendingTasks",
    count: (d) => d.pendingTasks?.length ?? 0,
    render: (d) => {
      const tasks = d.pendingTasks ?? [];
      return (
        <div>
          <TableHeader columns={[{ label: "Tarea", span: 7 }, { label: "Vencimiento", span: 3 }, { label: "Estado", span: 2 }]} />
          {tasks.length > 0 ? (
            tasks.map((task, i) => (
              <div key={task.id} className={`grid grid-cols-12 px-4 sm:px-6 py-3.5 items-center hover:bg-surface-sidebar/50 transition-colors ${i < tasks.length - 1 ? "border-b border-line" : ""}`}>
                <div className="col-span-7 flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-tone-orange shrink-0" />
                  <span className="text-sm font-medium text-text-primary line-clamp-1 pr-3">{task.title}</span>
                </div>
                <span className="col-span-3 text-xs text-text-secondary">
                  {task.dueDate ? formatDistanceToNow(new Date(task.dueDate), { addSuffix: true, locale: es }) : "Sin fecha"}
                </span>
                <span className="col-span-2"><Badge text="PENDIENTE" color="orange" /></span>
              </div>
            ))
          ) : (
            <EmptyState title="No hay tareas pendientes" />
          )}
        </div>
      );
    },
  },
  {
    id: "recent_deals",
    label: "Deals Recientes",
    icon: DollarCircleIcon,
    href: "/pipeline",
    dataKey: "recentDeals",
    count: (d) => d.recentDeals?.length ?? 0,
    render: (d) => {
      const deals = d.recentDeals ?? [];
      return (
        <div>
          <TableHeader columns={[{ label: "Fecha", span: 2 }, { label: "Título", span: 4 }, { label: "Etapa", span: 3 }, { label: "Valor", span: 3 }]} />
          {deals.length > 0 ? (
            deals.map((deal, i) => (
              <div key={deal.id} className={`grid grid-cols-12 px-4 sm:px-6 py-3.5 items-center hover:bg-surface-sidebar/50 transition-colors ${i < deals.length - 1 ? "border-b border-line" : ""}`}>
                <div className="col-span-2 flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: deal.stage.color }} />
                  <span className="text-xs text-text-secondary tabular-nums">{formatShortDate(new Date(deal.createdAt))}</span>
                </div>
                <span className="col-span-4 text-sm font-medium text-text-primary truncate pr-3">{deal.title}</span>
                <span className="col-span-3 text-sm text-text-secondary truncate pr-3">{deal.stage.name}</span>
                <span className="col-span-3 text-sm font-semibold text-text-primary tabular-nums">{formatMoney(deal.value ?? 0, deal.currency)}</span>
              </div>
            ))
          ) : (
            <EmptyState title="No hay deals registrados" />
          )}
        </div>
      );
    },
  },
  {
    id: "recent_payments_list",
    label: "Pagos Recientes",
    icon: Money02Icon,
    href: "/pipeline",
    dataKey: "recentPayments",
    count: (d) => d.recentPayments?.length ?? 0,
    render: (d) => {
      const payments = d.recentPayments ?? [];
      return (
        <div>
          <TableHeader columns={[{ label: "Fecha", span: 2 }, { label: "Deal / Cliente", span: 5 }, { label: "Monto", span: 3 }, { label: "Estado", span: 2 }]} />
          {payments.length > 0 ? (
            payments.map((p, i) => (
              <div key={p.id} className={`grid grid-cols-12 px-4 sm:px-6 py-3.5 items-center hover:bg-surface-sidebar/50 transition-colors ${i < payments.length - 1 ? "border-b border-line" : ""}`}>
                <div className="col-span-2 flex items-center gap-2">
                  <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${p.status === "RECIBIDO" ? "bg-tone-green" : p.status === "CANCELADO" ? "bg-text-secondary" : "bg-tone-orange"}`} />
                  <span className="text-xs text-text-secondary tabular-nums">{formatShortDate(new Date(p.createdAt))}</span>
                </div>
                <span className="col-span-5 text-sm font-medium text-text-primary truncate pr-3">{p.label}</span>
                <span className="col-span-3 text-sm font-semibold text-text-primary tabular-nums">{formatMoney(p.amount, p.currency)}</span>
                <span className="col-span-2">
                  <Badge text={paymentStatusLabel(p.status)} color={p.status === "RECIBIDO" ? "green" : p.status === "PENDIENTE" ? "orange" : "gray"} />
                </span>
              </div>
            ))
          ) : (
            <EmptyState title="No hay pagos registrados" />
          )}
        </div>
      );
    },
  },
  {
    id: "recent_projects_list",
    label: "Proyectos Recientes",
    icon: FolderKanbanIcon,
    href: "/projects",
    dataKey: "recentProjects",
    count: (d) => d.recentProjects?.length ?? 0,
    render: (d) => {
      const projects = d.recentProjects ?? [];
      return (
        <div>
          <TableHeader columns={[{ label: "Fecha", span: 2 }, { label: "Nombre", span: 5 }, { label: "Descripción", span: 5 }]} />
          {projects.length > 0 ? (
            projects.map((project, i) => (
              <div key={project.id} className={`grid grid-cols-12 px-4 sm:px-6 py-3.5 items-center hover:bg-surface-sidebar/50 transition-colors ${i < projects.length - 1 ? "border-b border-line" : ""}`}>
                <div className="col-span-2 flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-tone-green shrink-0" />
                  <span className="text-xs text-text-secondary tabular-nums">{formatShortDate(new Date(project.createdAt))}</span>
                </div>
                <span className="col-span-5 text-sm font-medium text-text-primary truncate pr-3">{project.name}</span>
                <span className="col-span-5 text-sm text-text-secondary truncate pr-3">{project.description || "Sin descripción"}</span>
              </div>
            ))
          ) : (
            <EmptyState title="No hay proyectos creados" />
          )}
        </div>
      );
    },
  },
];

export const TAB_MAP: Record<string, TabDefinition> = Object.fromEntries(TAB_REGISTRY.map((t) => [t.id, t]));

export const DEFAULT_TABS: string[] = ["latest_leads", "upcoming_appointments_list", "pending_tasks_list"];
