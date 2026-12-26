import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { parseBlocked, parseExtra } from "@/src/lib/booking-hours";
import { utcToZonedParts, zonedDateTimeToUtc } from "@/src/lib/manual-appointment";
import { plural } from "@/src/lib/vault-ui";

export async function orgToday(organizationId: string) {
  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { timezone: true } });
  const timezone = org?.timezone || "America/Cancun";
  const today = utcToZonedParts(new Date(), timezone).date;
  return { timezone, today, dayStart: zonedDateTimeToUtc(today, "00:00", timezone) ?? new Date() };
}

/** Crea o cambia un bloqueo. Con citas ese rato avisa antes de guardar: bloquear no las cancela. */
export async function saveBlocked(organizationId: string, body: Record<string, unknown>, id?: string) {
  const { timezone, today } = await orgToday(organizationId);
  const parsed = parseBlocked(body, timezone, today);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { start, end } = parsed.value;
  if (body.confirmed !== true) {
    const appointments = await prisma.appointment.count({
      where: { organizationId, status: "CONFIRMED", startTime: { lt: end }, endTime: { gt: start > new Date() ? start : new Date() } },
    });
    if (appointments > 0) {
      return NextResponse.json({ error: `Ya tienes ${plural(appointments, "cita", "citas")} en ese horario. Bloquear no ${appointments === 1 ? "la cancela" : "las cancela"}.`, appointments }, { status: 409 });
    }
  }
  if (!id) return NextResponse.json(await prisma.blockedTime.create({ data: { ...parsed.value, organizationId } }), { status: 201 });
  const { count } = await prisma.blockedTime.updateMany({ where: { id, organizationId }, data: parsed.value });
  return count ? NextResponse.json({ success: true }) : NextResponse.json({ error: "Ese bloqueo ya no existe." }, { status: 404 });
}

export async function saveExtra(organizationId: string, body: Record<string, unknown>, id?: string) {
  const { today } = await orgToday(organizationId);
  const parsed = parseExtra(body, today);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  if (!id) return NextResponse.json(await prisma.extendedAvailability.create({ data: { ...parsed.value, organizationId } }), { status: 201 });
  const { count } = await prisma.extendedAvailability.updateMany({ where: { id, organizationId }, data: parsed.value });
  return count ? NextResponse.json({ success: true }) : NextResponse.json({ error: "Ese día extra ya no existe." }, { status: 404 });
}
