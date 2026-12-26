import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { readProjectSync, writeProjectSync } from "@/src/lib/project-sync";

const ROOT = process.cwd();
const HIDDEN = { available: false } as const;

/** Escribe en la carpeta del proyecto: solo con el CRM abierto en desarrollo y solo la dueña. */
async function allowed(): Promise<boolean> {
  if (process.env.NODE_ENV !== "development") return false;
  const session = await auth();
  return session?.role === "OWNER";
}

export async function GET() {
  if (!(await allowed())) return NextResponse.json(HIDDEN);
  const state = readProjectSync(ROOT);
  return NextResponse.json(state ? { available: true, ...state } : HIDDEN);
}

export async function PUT(request: Request) {
  if (!(await allowed())) return NextResponse.json({ error: "Solo la dueña puede cambiarlo, con el CRM abierto en su equipo." }, { status: 403 });
  const body: unknown = await request.json().catch(() => null);
  const enabled = (body as { enabled?: unknown } | null)?.enabled;
  if (typeof enabled !== "boolean") return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
  try {
    const state = writeProjectSync(ROOT, enabled);
    return state ? NextResponse.json({ available: true, ...state }) : NextResponse.json({ error: "Este proyecto no tiene sincronización." }, { status: 404 });
  } catch (error) {
    console.error("PUT /api/settings/project-sync:", error);
    return NextResponse.json({ error: "No se pudo escribir el ajuste en el proyecto." }, { status: 500 });
  }
}
