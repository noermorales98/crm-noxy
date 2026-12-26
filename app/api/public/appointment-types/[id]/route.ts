import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { publicSchedule, upcomingExtraDates } from "@/src/lib/booking-slots";

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept, Accept-Language",
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Accept-Encoding",
  };
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Accept, Accept-Language",
      "Access-Control-Max-Age": "86400",
    }
  });
}

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  // Try to find by slug first, then by ID
  const appointmentType = await prisma.appointmentType.findFirst({
    where: {
      OR: [{ slug: id }, { id }],
      isActive: true
    },
    include: {
      schedule: { include: { slots: true } }
    }
  });

  if (!appointmentType) {
    return NextResponse.json({ error: "Not found" }, { status: 404, headers: corsHeaders() });
  }

  // Sin ids de la marca, del horario ni de la empresa.
  const { id: typeId, name, description, duration, color, location, slug, maxAdvanceDays, schedule } = appointmentType;
  return NextResponse.json(
    { id: typeId, name, description, duration, color, location, slug, maxAdvanceDays, schedule: publicSchedule(schedule), extraDates: await upcomingExtraDates(appointmentType.organizationId) },
    { headers: corsHeaders() },
  );
}
