import { NextResponse } from "next/server";
import type { KbSuggestionType } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { ShareAccessError, assertSharePageAccess } from "@/src/lib/kb-share-access";
import { lockKbPageContent } from "@/src/lib/kb-content-save";
import { LOST_ANCHOR } from "@/src/lib/kb-markdown-index";
import { kbNoteKey } from "@/src/lib/kb-note-key";
import { NOTE_LIMITS, anchorSuggestion, isTooLong } from "@/src/lib/kb-suggestions";
import { kbTextVersion } from "@/src/lib/kb-version";
import { notifyKbSuggestion } from "@/src/lib/notifications";

type Params = { params: Promise<{ token: string; pageId: string }> };

const VALID_TYPES: KbSuggestionType[] = ["COMMENT", "REPLACE", "DELETE", "INSERT"];

const NOTE_SELECT = {
  id: true,
  authorName: true,
  type: true,
  startOffset: true,
  endOffset: true,
  selectedText: true,
  suggestedText: true,
  comment: true,
  status: true,
  createdAt: true,
} as const;

function publicJson(body: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Content-Type", "application/json");
  return new NextResponse(JSON.stringify(body), { ...init, headers });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    },
  });
}

export async function GET(_req: Request, { params }: Params) {
  try {
    const { token, pageId } = await params;
    await assertSharePageAccess(token, pageId, "COMMENTATOR");

    const suggestions = await prisma.kbSuggestion.findMany({
      where: { pageId, status: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: 500,
      select: NOTE_SELECT,
    });

    return publicJson(suggestions);
  } catch (err) {
    if (err instanceof ShareAccessError) {
      return publicJson({ error: err.message }, { status: err.status });
    }
    console.error("[public kb suggestions GET]", err);
    return publicJson({ error: "Error del servidor" }, { status: 500 });
  }
}

export async function POST(req: Request, { params }: Params) {
  try {
    const { token, pageId } = await params;
    const { share, page } = await assertSharePageAccess(token, pageId, "COMMENTATOR");

    if (page.isFolder) {
      return publicJson({ error: "No se pueden añadir sugerencias a una carpeta" }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const authorName = typeof body.authorName === "string" ? body.authorName.trim().slice(0, 100) : "";
    if (!authorName) {
      return publicJson({ error: "El nombre es obligatorio" }, { status: 400 });
    }

    const type = body.type as KbSuggestionType;
    if (!VALID_TYPES.includes(type)) {
      return publicJson({ error: "Tipo inválido" }, { status: 400 });
    }

    const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);
    const selectedText = text(body.selectedText);
    const comment = text(body.comment);
    if (type === "COMMENT" && !comment) {
      return publicJson({ error: "La nota está vacía" }, { status: 400 });
    }
    if ([selectedText, comment, body.suggestedText].some(isTooLong)) {
      return publicJson({ error: "El texto es demasiado largo. Elige un trozo más corto" }, { status: 400 });
    }
    // La posición la propone el navegador, pero manda el texto que hay ahora en el servidor.
    const suggestedText = typeof body.suggestedText === "string" ? body.suggestedText : null;
    const content = page.content ?? "";
    const outdated = () => publicJson({ error: "El documento cambió mientras escribías. Copia tu propuesta y recarga la página" }, { status: 409 });
    // Una posición sobre un texto que ya cambió señalaría otra frase. Un cambio se rechaza; una nota se guarda sin sitio.
    const sameText = body.baseVersion === kbTextVersion({ title: "", content });
    if (!sameText && type !== "COMMENT") return outdated();
    const startOffset = !sameText ? LOST_ANCHOR : Number.isInteger(body.startOffset) ? (body.startOffset as number) : null;
    const anchor = anchorSuggestion(content, { type, selectedText, suggestedText, startOffset });
    if (!anchor.ok) {
      return publicJson({ error: anchor.reason }, { status: 400 });
    }
    const lost = { startOffset: LOST_ANCHOR, endOffset: LOST_ANCHOR };

    const suggestion = await prisma.$transaction(async (tx) => {
      // Si el equipo guarda justo ahora, la posición calculada arriba ya no vale.
      const current = await lockKbPageContent(tx, pageId);
      const moved = current?.content !== content;
      if (!current || (moved && type !== "COMMENT")) return null;
      // Con la página bloqueada, varias notas a la vez no se saltan el tope.
      const [pending, recent] = [
        await tx.kbSuggestion.count({ where: { pageId, status: "PENDING" } }),
        await tx.kbSuggestion.count({ where: { pageId, createdAt: { gt: new Date(Date.now() - 60_000) } } }),
      ];
      if (pending >= NOTE_LIMITS.pending) return "full" as const;
      if (recent >= NOTE_LIMITS.perMinute) return "fast" as const;
      return tx.kbSuggestion.create({
        data: {
          organizationId: share.organizationId,
          pageId,
          authorName,
          authorEmail: typeof body.authorEmail === "string" ? body.authorEmail.trim().slice(0, 190) || null : null,
          type,
          ...(selectedText && (moved || !sameText) ? lost : { startOffset: anchor.startOffset, endOffset: anchor.endOffset }),
          selectedText,
          suggestedText,
          comment,
        },
        select: NOTE_SELECT,
      });
    });
    if (!suggestion) return outdated();
    if (suggestion === "full") return publicJson({ error: "Este documento ya tiene muchas notas sin revisar. Avisa al equipo" }, { status: 429 });
    if (suggestion === "fast") return publicJson({ error: "Se están enviando muchas notas. Espera un minuto y vuelve a enviar" }, { status: 429 });

    // La sugerencia ya está guardada: si falla el aviso, no se pierde.
    await notifyKbSuggestion({ organizationId: share.organizationId, pageId, pageTitle: page.title, authorName });

    return publicJson({ ...suggestion, noteKey: kbNoteKey(suggestion.id) }, { status: 201 });
  } catch (err) {
    if (err instanceof ShareAccessError) {
      return publicJson({ error: err.message }, { status: err.status });
    }
    console.error("[public kb suggestions POST]", err);
    return publicJson({ error: "Error del servidor" }, { status: 500 });
  }
}
