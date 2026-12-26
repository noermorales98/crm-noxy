import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { assertOrgRefs } from "@/src/lib/org-refs";
import { auth } from "@/auth";

/** Lo que la lista pinta de cada tarea; crear y editar devuelven lo mismo para no tener que volver a pedirla. */
const TASK_INCLUDE = {
  assignedTo: { select: { name: true, email: true } },
  deal: { select: { id: true, title: true } },
  contact: { select: { id: true, firstName: true, lastName: true } },
  project: { select: { id: true, name: true, icon: true } },
  company: { select: { id: true, name: true } },
  form: { select: { id: true, name: true } },
  appointment: { select: { id: true, startTime: true, guestName: true, title: true, appointmentType: { select: { name: true } } } },
} as const;

const LINKS = ["projectId", "companyId", "formId", "appointmentId"] as const;

const GONE_LINK = "Algo de lo que vinculaste ya no existe. Elige otra opción.";

const validDate = (value: unknown) => !value || (typeof value === "string" && !Number.isNaN(new Date(value).getTime()));

export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentOrganizationId = (session as any).currentOrganizationId;
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");

    const tasks = await prisma.task.findMany({
      where: {
        organizationId: currentOrganizationId,
        ...(projectId ? { projectId } : {}),
      },
      include: TASK_INCLUDE,
      orderBy: [
        { isCompleted: "asc" },
        { dueDate: "asc" },
      ],
    });

    return NextResponse.json(tasks);
  } catch (error: any) {
    console.error("GET /api/tasks error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentOrganizationId = (session as any).currentOrganizationId;

    const user = await prisma.user.findUnique({ where: { email: session.user.email } });
    if (!user) {
      return NextResponse.json({ error: "No encontramos tu usuario. Vuelve a entrar." }, { status: 404 });
    }

    const body = await req.json();
    const { title, description, dueDate, dealId, contactId, projectId, companyId, formId, appointmentId } = body;

    if (typeof title !== "string" || !title.trim()) {
      return NextResponse.json({ error: "Escribe qué hay que hacer." }, { status: 400 });
    }
    if (!validDate(dueDate)) return NextResponse.json({ error: "La fecha no es válida." }, { status: 400 });

    const refError = await assertOrgRefs(prisma as never, currentOrganizationId, { dealId, contactId, projectId, companyId, formId, appointmentId });
    if (refError) return NextResponse.json({ error: GONE_LINK }, { status: 400 });

    const task = await prisma.task.create({
      data: {
        title: title.trim(),
        description: description || null,
        dueDate: dueDate ? new Date(dueDate) : null,
        dealId: dealId || null,
        contactId: contactId || null,
        projectId: projectId || null,
        companyId: companyId || null,
        formId: formId || null,
        appointmentId: appointmentId || null,
        organizationId: currentOrganizationId,
        assignedToId: user.id
      },
      include: TASK_INCLUDE,
    });

    if (task.projectId) {
      await prisma.projectActivity.create({
        data: {
          type: "TASK_CREATED",
          description: `Tarea creada: ${task.title}`,
          projectId: task.projectId,
          organizationId: currentOrganizationId,
          createdById: user.id,
        },
      });
    }

    return NextResponse.json(task, { status: 201 });
  } catch (error: any) {
    console.error("POST /api/tasks error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    
    const currentOrganizationId = (session as any).currentOrganizationId;
    
    const body = await req.json();
    const { id, isCompleted, title, description, dueDate } = body;

    const editsFields = title !== undefined || description !== undefined || dueDate !== undefined || LINKS.some((key) => body[key] !== undefined);
    if (!id || (isCompleted === undefined && !editsFields)) {
      return NextResponse.json({ error: "No se envió ningún cambio." }, { status: 400 });
    }
    if (title !== undefined && !String(title).trim()) {
      return NextResponse.json({ error: "Escribe qué hay que hacer." }, { status: 400 });
    }
    if (!validDate(dueDate)) return NextResponse.json({ error: "La fecha no es válida." }, { status: 400 });

    const existingTask = await prisma.task.findUnique({ where: { id } });
    
    if (!existingTask || existingTask.organizationId !== currentOrganizationId) {
      return NextResponse.json({ error: "Esta tarea ya no existe." }, { status: 404 });
    }

    // Vínculos: un id vincula, null o "" desvincula y lo que no se envía se conserva. Deben ser de la organización.
    const links = Object.fromEntries(LINKS.filter((key) => body[key] !== undefined).map((key) => [key, body[key] || null]));
    const refError = await assertOrgRefs(prisma as never, currentOrganizationId, links);
    if (refError) return NextResponse.json({ error: GONE_LINK }, { status: 400 });

    const updatedTask = await prisma.task.update({
      where: { id },
      data: {
        ...(isCompleted !== undefined ? { isCompleted } : {}),
        ...(title !== undefined ? { title: String(title).trim() } : {}),
        ...(description !== undefined ? { description: description ? String(description) : null } : {}),
        ...(dueDate !== undefined ? { dueDate: dueDate ? new Date(dueDate) : null } : {}),
        ...links,
      },
      include: TASK_INCLUDE,
    });

    if (isCompleted && !existingTask.isCompleted && existingTask.projectId) {
      await prisma.projectActivity.create({
        data: {
          type: "TASK_COMPLETED",
          description: `Tarea completada: ${existingTask.title}`,
          projectId: existingTask.projectId,
          organizationId: currentOrganizationId,
          createdById: (session as any).user.id,
        },
      });
    }

    return NextResponse.json(updatedTask);
  } catch (error: any) {
    console.error("PATCH /api/tasks error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
