import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { loadOpenStarts } from "@/src/lib/booking-slots";
import { isIsoDate } from "@/src/components/ui/date-time-math";

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept, Accept-Language",
    "Access-Control-Max-Age": "86400",
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Accept-Encoding",
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const { searchParams } = new URL(req.url);
  const dateStr = searchParams.get("date"); // YYYY-MM-DD (in the guest's calendar view)
  const guestTz = searchParams.get("tz") || "America/Mexico_City";

  if (!dateStr) {
    return NextResponse.json({ error: "date param required" }, { status: 400, headers: corsHeaders() });
  }

  try {
    // Validate tz
    Intl.DateTimeFormat(undefined, { timeZone: guestTz });
  } catch {
    return NextResponse.json({ error: "Invalid timezone" }, { status: 400, headers: corsHeaders() });
  }

  const appointmentType = await prisma.appointmentType.findUnique({
    where: { id },
    include: { schedule: { include: { slots: true } } }
  });

  if (!appointmentType || !appointmentType.isActive) {
    return NextResponse.json({ error: "Not found" }, { status: 404, headers: corsHeaders() });
  }

  if (!isIsoDate(dateStr)) return NextResponse.json({ error: "La fecha no es válida." }, { status: 400, headers: corsHeaders() });
  const starts = await loadOpenStarts(appointmentType, dateStr);
  return NextResponse.json({ slots: starts.map((start) => start.toISOString()) }, { headers: corsHeaders() });
}
