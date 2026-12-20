import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { Briefcase01Icon, Calendar03Icon, Call02Icon, Clock01Icon, Location01Icon, Mail01Icon, User02Icon, Video01Icon } from "@hugeicons/core-free-icons";
import { linkHost, meetingLink } from "@/src/lib/appointment-detail";
import { Chip, type ChipTone } from "@/src/components/ui";

const STATUS_TONES: Record<string, ChipTone> = { CONFIRMED: "neutral", COMPLETED: "done", CANCELLED: "late", NO_SHOW: "warn" };
const STATUS_LABELS: Record<string, string> = { CONFIRMED: "Confirmada", COMPLETED: "Completada", CANCELLED: "Cancelada", NO_SHOW: "No asistió" };

// El marco del producto fuerza 44 px a todo enlace: se anula con min-h-0!/min-w-0! y la pastilla mide 32 px en móvil y 24 en escritorio.
const PILL = "relative inline-flex h-8 min-h-0! min-w-0! max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface-app px-2.5 text-xs text-text-secondary-strong lg:h-6";
// En móvil el área de toque de un enlace crece 6 px arriba y abajo (44 px) sin cambiar lo que se ve; las filas se separan 12 px para no pisarse.
const PILL_LINK = `${PILL} font-medium outline-none before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus lg:before:hidden`;

type Props = {
  status: string;
  /** La cita ya terminó y nadie registró si se hizo: el estado se muestra como aviso. */
  needsResult?: boolean;
  /** La cita está confirmada y aún no termina: un lugar que es enlace se ofrece para unirse. */
  canJoin?: boolean;
  /** Día y horario, ya formateados, cada uno en su pastilla. */
  date: string;
  time: string;
  /** Persona de la cita: el contacto del CRM si existe, si no el nombre que dejó al agendar. */
  person: { name: string; href?: string };
  deal?: { title: string; href: string } | null;
  details: { typeName: string | null; location: string | null; email: string | null; phone: string | null };
};

function Pill({ icon, href, children, className = "" }: { icon?: typeof User02Icon; href?: string; children: string; className?: string }) {
  const body = (
    <>
      {icon && <HugeiconsIcon icon={icon} size={12} aria-hidden="true" />}
      <span className="truncate">{children}</span>
    </>
  );
  if (!href) return <span className={`${PILL} ${className}`}>{body}</span>;
  const external = href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("http");
  return external ? (
    <a href={href} className={`${PILL_LINK} ${className}`} {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}>
      {body}
    </a>
  ) : (
    <Link href={href} className={`${PILL_LINK} ${className}`}>
      {body}
    </Link>
  );
}

/** Datos de la cita en pastillas redondas, justo debajo de la barra: estado, persona, deal, fecha, hora, tipo, lugar, correo y teléfono. */
export default function AppointmentInfoPills({ status, needsResult = false, canJoin = false, date, time, person, deal, details }: Props) {
  return (
    <div id="appointment-info" tabIndex={-1} aria-label="Datos de la cita" className="flex flex-wrap items-center gap-x-1.5 gap-y-3 rounded-control lg:gap-y-1.5 outline-none focus-visible:ring-2 focus-visible:ring-focus">
      {needsResult ? <Chip tone="warn">Falta registrar resultado</Chip> : <Chip tone={STATUS_TONES[status] ?? "neutral"}>{STATUS_LABELS[status] ?? status}</Chip>}
      <Pill icon={User02Icon} href={person.href} className="max-w-[16rem]">{person.name}</Pill>
      {deal && <Pill icon={Briefcase01Icon} href={deal.href} className="max-w-[16rem]">{deal.title}</Pill>}
      <Pill icon={Calendar03Icon} className="tabular-nums">{date}</Pill>
      <Pill icon={Clock01Icon} className="tabular-nums">{time}</Pill>
      {details.typeName && <Pill>{details.typeName}</Pill>}
      {/* Un lugar que es un enlace se abre con su dominio a la vista; solo una cita confirmada que no ha terminado dice «Unirse». */}
      {details.location &&
        (meetingLink(details.location) ? (
          <Pill icon={Video01Icon} href={meetingLink(details.location)!} className="max-w-[16rem]">
            {canJoin ? `Unirse · ${linkHost(meetingLink(details.location)!)}` : linkHost(meetingLink(details.location)!)}
          </Pill>
        ) : (
          <Pill icon={Location01Icon} className="max-w-[16rem]">{details.location}</Pill>
        ))}
      {details.email && <Pill icon={Mail01Icon} href={`mailto:${details.email}`} className="max-w-[16rem]">{details.email}</Pill>}
      {details.phone && <Pill icon={Call02Icon} href={`tel:${details.phone}`} className="tabular-nums">{details.phone}</Pill>}
    </div>
  );
}
