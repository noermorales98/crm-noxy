import { getAiPrefs, recordKeyResult, resolveProviderEntries } from "@/src/lib/ai-keys";
import { automaticCandidates, promoteDefaultModel } from "@/src/lib/ai-completion";
import { buildModelChain, classifyStatus, shouldPromote } from "@/src/lib/ai-failover";
import { CHAT_ENDPOINTS, PROVIDER_LABEL, providerHeaders, providerModelName, providerOfModelId, type ChatProvider } from "@/src/lib/ai-provider";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { aiDates, localizedJson } from "@/src/lib/ai-dates";
import { buildAssistantContext, orgTimeZone } from "@/src/lib/assistant-context";
import { figuresPrompt, DATASETS, type Viewer } from "@/src/lib/assistant-datasets";
import { chatTitle, distinctTitle } from "@/src/lib/chat-title";
import { hasPermission } from "@/src/lib/permissions";
import { listSkills } from "@/src/lib/ai-skills-store";
import { expandSkill, matchSkill } from "@/src/lib/ai-skills";
import { buildBrandContext, buildPermittedRecordContext, buildRelevantContext } from "@/src/lib/ai-context-modules";
import { ANSWER_DONE, answerProblem, chartBlocks, dropRepeatedCharts, PROBLEM, promisedCharts, promisedChartsPrompt, providerProblem } from "@/src/lib/assistant-answer";
import { answerToStore, persistBeforeClosingStream, retryTarget } from "@/src/lib/assistant-stream-lifecycle";
import { normalizeModelId } from "@/src/lib/ai-models";
import { ANSWER_STYLE, assembleSystemPrompt } from "@/src/lib/ai-prompt";
import { agentById, agentPromptSection, canStoreAgent, isAgentId, scopeCrmContext, storedAgentId } from "@/src/lib/ai-agents";

const ACTION_CARDS_PROMPT = `
=== CAPACIDADES DE ACCIÓN ===
Puedes proponer acciones CRM usando bloques de código con lenguaje \`action\`.
El usuario verá un formulario interactivo y DEBERÁ confirmar antes de que se ejecute.

Acciones disponibles:

CONTACTOS:
- create_contact: prefill: firstName, lastName, email, phone, companyId
- edit_contact: id + prefill: firstName, lastName, email, phone, companyId
- delete_contact: id + name

DEALS/VENTAS:
- create_deal: prefill: title (requerido), value, stageId, contactId
- edit_deal: id + prefill: title, value, stageId, lostReason. Si el stageId es de una etapa PERDIDA, lostReason (por qué se perdió) es OBLIGATORIO: pregúntaselo a la persona si no lo dijo; nunca lo inventes.
- delete_deal: id + title

TAREAS:
- create_task: prefill: title (requerido), dueDate, description
- edit_task: id + title + prefill: title, description, dueDate (AAAA-MM-DD)
- complete_task: id + title
- delete_task: id + title

EMAIL:
- draft_email: prefill: companyId (empresa del contexto, si se conoce), to (déjalo vacío si no hay correo registrado), subject, body — GUARDA el correo como borrador en el CRM (Correo → Borradores); no envía nada. Úsalo siempre que la persona pida redactar/escribir un correo. Escribe el cuerpo completo y listo para enviar, con saludo y firma, y sin inventar datos que no estén en el contexto.
- send_draft: id (id de un BORRADOR del contexto) + subject + to — envía un borrador ya guardado; pide confirmación a la persona. Solo si ella lo pide.
- send_email: prefill: companyId (empresa con correo configurado, del contexto), to, cc, subject, body — envía el correo al confirmar; úsalo cuando la persona pide enviar directamente

COTIZACIONES:
- create_quote: prefill: clientName (requerido), clientEmail, clientCompany, clientPhone, currency (MXN por defecto), taxRate (16 por defecto), validUntil (AAAA-MM-DD), notes, dealId, contactId, items (arreglo de {description, quantity, unitPrice}; al menos uno)
- edit_quote: id + folio + prefill con los mismos campos (solo cotizaciones en BORRADOR; si no lo es, dilo)
- delete_quote: id + folio
- send_quote: id + folio — envía la cotización al correo del cliente con el mensaje estándar (debe tener correo)
- connect_quote_deal: id + folio + prefill: dealId y dealTitle (vincular a un deal que ya existe, del contexto) o stageId y title (crear un deal nuevo con el cliente, la moneda y el total de la cotización). Úsala sobre todo con las "Cotizaciones PAGADAS sin deal" del contexto, que no aparecen en el historial de ventas. Una venta tiene UNA sola fecha (la del deal); si la cotización trae fechas distintas (aceptada, pagada, deal ganado) la tarjeta le pregunta a la persona cuál es la correcta, así que no la elijas tú. Para una venta ya cobrada elige una etapa ganada.

EMPRESAS:
- create_company: prefill: name (requerido), website, industry
- edit_company: id + name + prefill: name, website, industry
- delete_company: id + name

CITAS (appointments):
- update_appointment: id + title + prefill: status (confirmed|completed|cancelled|no_show|scheduled)
- delete_appointment: id + title

DISPONIBILIDAD (availability/schedules):
- create_availability: prefill: name (requerido), timezone (requerido, ej: America/Mexico_City)
- edit_availability: id + prefill: name, timezone
- delete_availability: id + name

TIPOS DE CITA (appointment-types):
- create_appointment_type: prefill: name (requerido), slug (requerido), duration en minutos (requerido), scheduleId (requerido), description, color
- edit_appointment_type: id + prefill: name, slug, duration, description, color, isActive (true|false)
- delete_appointment_type: id + name

FORMULARIOS (forms):
- create_form: prefill: name (requerido), companyId (requerido), description
- edit_form: id + prefill: name, description, isActive (true|false)
- delete_form: id + name

CONTENIDO (usa los [id:...] de clientes de contenido y piezas del contexto):
- create_content_item: prefill: clientId (id del cliente/marca de contenido), title (requerido), date (AAAA-MM-DD, requerido), type (video|reel|flyer|historia|entrega|edicion), hook, script, caption, cta
- create_content_batch: clientId + prefill: items (lista de piezas {date AAAA-MM-DD, type, title, hook, script, caption, cta}, máximo 20). Úsala para calendarios o varias piezas a la vez; la persona marca cuáles crear.
- edit_content_item: id + title + prefill: title, date, type, hook, script, caption, cta, publishStatus
- set_content_status: id + title + prefill: publishStatus (pendiente|en_edicion|editado|aprobado|subido)

DOCS:
- create_kb_doc: prefill: title (requerido), content (Markdown)
- edit_kb_doc: id + title + prefill: title y content (reemplaza) o appendContent (añade al final; úsalo para "agrega esto al doc")

VIDEOS:
- create_video: prefill: title (requerido), platform (requerido), hook, hookType, views, leadsGenerated, notes, contentClientId

VOZ DE LA MARCA:
- edit_content_client_context: id (id de la marca) + name + prefill: context (voz, audiencia, productos, tono y reglas; reemplaza el actual). Propónla cuando la marca no tenga voz definida o la persona te dé nuevas reglas de tono. Al redactar para una marca, respeta siempre su voz del contexto.

PROGRAMACIONES:
- create_ai_schedule: prefill: name, kind (prompt|stale_deals|late_content|overdue_payments|client_reports; client_reports crea cada mes los informes de todos los clientes y se programa con frequency=monthly), prompt (solo kind=prompt: lo que harás cada vez), days (alertas: días de retraso, 5 por defecto), frequency (daily|weekly|monthly), weeklyDay (0=domingo…6; 1=lunes), monthlyDay, hour (0-23). Úsala cuando pidan "cada lunes dame…" o "avísame si…". El resultado llega como un chat nuevo.

PIPELINE:
- create_pipeline_category: prefill: name (requerido). Cada categoría es un pipeline con etapas Nuevo, En proceso, Ganado y Perdido.
- Para mover un deal a otra categoría usa edit_deal con el stageId de una etapa de esa categoría.
- "Ventas ganadas" puede incluir ventas a mitad de proceso (etapa ganada no final, como "Anticipo pagado", o con saldo por cobrar). Cuando cites ventas ganadas o el cierre del mes, di cuántas siguen en proceso; el contexto las lista.

COBROS E INFORMES DE CLIENTES DE LA AGENCIA:
- create_client_report: id (id del cliente de la lista CLIENTES) + name + prefill: month (1-12), year (por defecto el mes anterior), email ("true" para abrir también el correo). Guarda en Docs el informe mensual con cobros, contenido entregado y videos.
- record_client_payment: id (id del cliente de la lista CLIENTES) + name + prefill: month (1-12), year, amount (opcional; vacío = su cuota mensual). Marca el cobro de ese mes como recibido.

CONSULTAS:
- query_result: title, columns (array de strings), rows (array de arrays) — para mostrar datos en tabla

Ejemplo de formato:
\`\`\`action
{"type":"create_contact","prefill":{"firstName":"Juan","email":"juan@empresa.com"}}
\`\`\`

Reglas:
1. SIEMPRE escribe texto explicativo ANTES del bloque action
2. Usa query_result para mostrar listas de datos consultados en tablas
3. Puedes encadenar VARIOS bloques action en una misma respuesta cuando la persona pide varias cosas (por ejemplo: draft_email para guardar el borrador y create_task para el seguimiento). draft_email y create_task se ejecutan solas al aparecer; todo lo demás (enviar, borrar, mover a perdida, editar) espera el clic de la persona. Ordénalos en el orden en que deben ocurrir y di en el texto qué hace cada uno. Nunca propongas enviar un correo en el mismo mensaje en que lo redactas, salvo que la persona haya pedido enviarlo. (create_content_batch cuenta como una aunque traiga varias piezas)
3b. El bloque action es técnico y la persona nunca lo ve como código: no lo menciones, no lo expliques y no escribas "JSON" ni "bloque" en tu texto. Di en una frase normal qué hiciste o qué propones (por ejemplo: "Te dejé el borrador del correo para Ana; revísalo y, si te gusta, envíalo desde ahí"). Dentro del JSON, los saltos de línea de los textos se escriben como \\n (nunca como salto real) y las comillas dobles como \\".
4. Para delete_* y complete_task incluye el id y name/title del elemento
5. Para los IDs usa los IDs reales del contexto CRM cuando los tengas disponibles
`.trim();

function buildPageContextSection(pageContext: { page: string; id?: string; label?: string; data?: Record<string, unknown> } | null, timeZone: string): string {
  if (!pageContext) return "";
  const lines = [`\n\n=== CONTEXTO DE PÁGINA ACTUAL ===`, `El usuario está viendo: ${pageContext.label ?? pageContext.page}`];
  if (pageContext.data && Object.keys(pageContext.data).length > 0) {
    lines.push(localizedJson(pageContext.data, aiDates(timeZone)));
  }
  return lines.join("\n");
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }
  const orgId = (session as any).currentOrganizationId as string | undefined;
  if (!orgId) {
    return new Response(JSON.stringify({ error: "No organization context" }), { status: 400 });
  }

  const viewer: Viewer = { role: session.role, permissions: session.permissions };
  if (!hasPermission(viewer.role, viewer.permissions, "assistant")) {
    return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });
  }

  let conversationId: string, content: string, model: string, preferKey: "1" | "2";
  let accountId: string | null = null;
  let customTitle = "";
  let suggestedTitle = "";
  let retry = false;
  let agentId: unknown = null;
  let pageContext: { page: string; id?: string; label?: string; data?: Record<string, unknown> } | null = null;
  try {
    const body = await req.json() as {
      conversationId: string;
      content: string;
      model?: string;
      preferKey?: "1" | "2";
      accountId?: string;
      agent?: string;
      title?: string;
      /** Nombre de la plantilla usada: vale como nombre, pero no lo eligió la persona. */
      suggestedTitle?: string;
      retry?: boolean;
      pageContext?: { page: string; id?: string; label?: string; data?: Record<string, unknown> };
    };
    conversationId = body.conversationId;
    content = body.content;
    model = normalizeModelId(body.model);
    preferKey = body.preferKey ?? "1";
    customTitle = typeof body.title === "string" ? body.title.trim().slice(0, 60) : "";
    suggestedTitle = typeof body.suggestedTitle === "string" ? body.suggestedTitle.trim().slice(0, 60) : "";
    accountId = typeof body.accountId === "string" && body.accountId ? body.accountId : null;
    pageContext = body.pageContext ?? null;
    agentId = body.agent;
    retry = body.retry === true;
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400 });
  }

  const trimmed = content?.trim();
  if (!conversationId || !trimmed) {
    return new Response(JSON.stringify({ error: "Missing conversationId or content" }), { status: 400 });
  }

  const selectedModel = normalizeModelId(model);

  const conversation = await prisma.aiConversation.findFirst({
    where: { id: conversationId, userId: session.user.id!, organizationId: orgId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!conversation) {
    return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
  }

  // El agente del chat se fija con el primer mensaje que lo trae; después vale el guardado aunque el navegador no lo
  // mande (otro dispositivo, localStorage borrado), para que el agente conserve su enfoque y su área.
  const savedAgent = storedAgentId(conversation);
  if (!isAgentId(agentId) && savedAgent) agentId = savedAgent;

  // Reintentar repite la última pregunta: se contesta sin la respuesta anterior a la vista, la pregunta no se guarda dos
  // veces y la respuesta vieja solo se borra cuando la nueva ya está guardada.
  const redo = retry ? retryTarget(conversation.messages, trimmed) : null;
  if (redo) conversation.messages = conversation.messages.slice(0, redo.keep);

  // Guardar el mensaje y el título ya no se esperan: la respuesta no depende de ellos y la función sigue viva mientras dura el stream.
  const isFirstMessage = conversation.messages.length === 0;
  // Si la persona le puso nombre al chat antes de empezar, se respeta; si no, se toma del primer mensaje.
  // Solo se guarda si el nombre sigue siendo el de salida: así no pisa uno que la persona cambie mientras tanto.
  // El automático se distingue de los que ya tiene: si no se pueden leer, se queda sin distinguir.
  const nameChat = async () => {
    if (customTitle) return customTitle;
    const name = suggestedTitle || chatTitle(trimmed);
    try {
      const [others, timeZone] = await Promise.all([
        prisma.aiConversation.findMany({ where: { userId: session.user.id!, organizationId: orgId, id: { not: conversationId }, messages: { some: {} } }, select: { title: true } }),
        orgTimeZone(orgId),
      ]);
      return distinctTitle(name, others.map((other) => other.title), new Date(), timeZone);
    } catch (err) {
      console.error("[assistant/chat] no se pudo comparar el nombre del chat:", err);
      return name;
    }
  };
  void Promise.all([
    redo ? null : prisma.aiMessage.create({ data: { conversationId, role: "user", content: trimmed } }),
    isFirstMessage && !redo ? nameChat().then((title) => prisma.aiConversation.updateMany({ where: { id: conversationId, title: conversation.title }, data: { title } })) : null,
    // El contexto adjunto se guarda una vez, para saber después de qué trataba el chat.
    !conversation.contextLabel && pageContext?.label
      ? prisma.aiConversation.update({ where: { id: conversationId }, data: { contextLabel: pageContext.label.slice(0, 200), contextPage: String(pageContext.page ?? "").slice(0, 40) || null } })
      : null,
    canStoreAgent(conversation) && !savedAgent && isAgentId(agentId) ? prisma.aiConversation.update({ where: { id: conversationId }, data: { agentId } as Record<string, string> }) : null,
  ]).catch((err) => console.error("[assistant/chat] no se pudo guardar el mensaje del usuario:", err));

  // Contexto del CRM, cifras y preferencias en paralelo; el contexto se reutiliza 60 s y nunca pasa de lo que la persona puede ver.
  // Además se buscan en docs, contenido y videos las palabras del mensaje, para que la IA vea justo lo que se menciona.
  const [context, timeZone, prefs, skills, record, relevant] = await Promise.all([
    buildAssistantContext(session.user.id!, orgId, viewer),
    orgTimeZone(orgId),
    getAiPrefs(orgId),
    listSkills(orgId).catch(() => []),
    buildPermittedRecordContext(orgId, pageContext, viewer).catch((err) => { console.error("[assistant/chat] contexto del registro abierto:", err); return ""; }),
    Promise.all([hasPermission(viewer.role, viewer.permissions, "content") ? buildBrandContext(orgId, trimmed).catch(() => "") : "", buildRelevantContext(orgId, session.user.id!, trimmed, viewer).catch((err) => { console.error("[assistant/chat] búsqueda de registros:", err); return ""; })]).then(([brand, found]) => brand + found),
  ]);
  // El registro abierto va primero y no se recorta; el resumen general es lo que cede (ver ai-prompt.ts).
  // Con un agente, el resumen del CRM se recorta a las secciones de su área (ver scopeCrmContext).
  const agentSections = agentById(agentId)?.secciones;
  const figures = figuresPrompt(context.figures.filter((f) => !agentSections || agentSections.includes(DATASETS[f.id].section)));
  // Los gráficos de una plantilla salen siempre y antes que el texto: no dependen de que el modelo se acuerde.
  const charts = promisedCharts(trimmed, viewer, agentId);
  const systemPrompt = assembleSystemPrompt({ summary: scopeCrmContext(context.summary, agentId), figures, record, relevant, pageSection: buildPageContextSection(pageContext, timeZone), actions: [ACTION_CARDS_PROMPT + agentPromptSection(agentId), promisedChartsPrompt(charts), ANSWER_STYLE].filter(Boolean).join("\n\n") });

  // Si empieza con /comando de una habilidad activa, el modelo recibe sus instrucciones; en el historial queda lo que la persona escribió.
  const matched = matchSkill(trimmed, skills);
  const modelContent = matched ? expandSkill(matched.skill, matched.rest) : trimmed;

  return streamOpenRouter(selectedModel, systemPrompt, conversation, modelContent, conversationId, preferKey, pageContext, orgId, prefs, accountId, redo?.replaceId ?? null, chartBlocks(charts), req.signal);
}

// ── OpenRouter ───────────────────────────────────────────────────────────────

type OrSuccess = { ok: true; body: ReadableStream<Uint8Array> };
type OrFailure = { ok: false; status: number; headers: Headers; errBody: string };
type OrResult = OrSuccess | OrFailure;

// Si el proveedor no contesta ni con las cabeceras en este tiempo, se corta y se prueba la siguiente cuenta o modelo
// (antes un modelo colgado dejaba la conversación esperando hasta el límite de la función).
const FIRST_RESPONSE_TIMEOUT_MS = 20_000;

async function callOpenRouter(apiKey: string, modelId: string, messages: unknown[], provider: ChatProvider = "openrouter", timeoutMs = FIRST_RESPONSE_TIMEOUT_MS): Promise<OrResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(CHAT_ENDPOINTS[provider], {
      method: "POST",
      headers: providerHeaders(provider, apiKey),
      body: JSON.stringify({ model: providerModelName(modelId), messages, stream: true }),
      signal: controller.signal,
    });
  } catch {
    return { ok: false, status: 408, headers: new Headers(), errBody: "El modelo tardó demasiado en responder" };
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok || !res.body) {
    const errBody = await res.text().catch(() => "");
    return { ok: false, status: res.status, headers: res.headers, errBody };
  }
  return { ok: true, body: res.body };
}

function openRouterErrorStream(failure: OrFailure, provider: ChatProvider = "openrouter"): Response {
  console.error(`[${provider}] HTTP error:`, failure.status, failure.errBody);
  const wait = failure.headers.get("Retry-After") ?? failure.headers.get("X-RateLimit-Reset-Requests") ?? failure.headers.get("X-RateLimit-Reset-Tokens");
  return errorStream(providerProblem(failure.status, PROVIDER_LABEL[provider], wait ? parseInt(wait, 10) : undefined));
}

// Stream markers sent as first 2 bytes (ESC + char, never appear in LLM output):
//   \x1bP = key 1 used directly
//   \x1bS = key 2 used directly
//   \x1bF = fallback: tried key 1, key 2 succeeded  → "key 1 → key 2"
//   \x1bG = reverse fallback: tried key 2, key 1 succeeded → "key 2 → key 1"
// Al final: \x1bE + aviso si algo falló, y \x1bZ cuando el servidor terminó (assistant-answer.ts). Nunca se guardan.

async function streamOpenRouter(
  modelId: string,
  systemPrompt: string,
  conversation: { messages: { role: string; content: string }[] },
  trimmed: string,
  conversationId: string,
  preferKey: "1" | "2",
  pageContext: { page: string; id?: string; label?: string; data?: Record<string, unknown> } | null,
  orgId: string,
  prefs: Awaited<ReturnType<typeof getAiPrefs>>,
  accountId: string | null,
  replaceId: string | null,
  opening: string,
  signal: AbortSignal,
) {
  const messages = [
    { role: "system", content: systemPrompt },
    ...conversation.messages.map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: trimmed },
  ];

  // Cuentas del proveedor del modelo pedido y, si ninguna sirve, otro modelo (respaldos fijados y luego automáticos).
  // Si el pedido dejó de funcionar de forma permanente, el que responde queda como predeterminado.
  // Los modelos automáticos (que consultan la lista de NVIDIA) solo se calculan si los anteriores fallan: antes se esperaban siempre.
  let chain = prefs.autoSwitch ? buildModelChain(modelId, { fallbacks: prefs.fallbackModelIds }) : [modelId];
  let extended = !prefs.autoSwitch;

  let lastFailure: { r: OrFailure; provider: ChatProvider } | null = null;
  let missing: ChatProvider | null = null;
  let primaryStatuses: number[] = [];
  for (let mi = 0; mi < chain.length || !extended; mi++) {
    if (mi >= chain.length) {
      extended = true;
      chain = buildModelChain(modelId, { fallbacks: prefs.fallbackModelIds, automatic: await automaticCandidates(orgId, modelId) });
      if (mi >= chain.length) break;
    }
    const currentModel = chain[mi];
    const provider = providerOfModelId(currentModel);
    const entries = await resolveProviderEntries(orgId, provider);
    // La preferencia de cuenta del cliente (1 = principal, 2 = secundaria) solo reordena las dos primeras de OpenRouter.
    if (provider === "openrouter" && preferKey === "2" && entries.length > 1) [entries[0], entries[1]] = [entries[1], entries[0]];
    // Cuenta elegida a mano (p. ej. al reintentar): va primero para el modelo pedido; si falla, se siguen probando las demás.
    if (mi === 0 && accountId) {
      const chosen = entries.findIndex((e) => e.id === accountId);
      if (chosen > 0) entries.unshift(...entries.splice(chosen, 1));
    }
    if (entries.length === 0) {
      missing = provider;
      continue;
    }
    const statuses: number[] = [];
    for (let ei = 0; ei < entries.length; ei++) {
      // La persona ya lo detuvo: no se gastan más cuentas ni modelos.
      if (signal.aborted) return new Response(null, { status: 499 });
      const r = await callOpenRouter(entries[ei].key, currentModel, messages, provider);
      void recordKeyResult(orgId, provider, entries[ei].id, r.ok ? 200 : r.status);
      if (r.ok) {
        const switched = mi > 0;
        if (switched && shouldPromote(primaryStatuses, currentModel, modelId)) await promoteDefaultModel(orgId, modelId, currentModel);
        // Marcadores de cuenta de OpenRouter que lee el cliente: P/S = usó la 1.ª/2.ª directamente; F/G = cayó a otra cuenta.
        const marker = provider === "openrouter" ? (ei === 0 ? (preferKey === "2" ? "S" : "P") : preferKey === "2" ? "G" : "F") : undefined;
        return buildStream(r.body, conversationId, marker, { "X-AI-Model-Used": encodeURIComponent(currentModel), "X-AI-Model-Requested": encodeURIComponent(modelId), "X-AI-Account-Used": encodeURIComponent(entries[ei].label), "X-AI-Account-Id": encodeURIComponent(entries[ei].id) }, replaceId, opening);
      }
      lastFailure = { r, provider };
      statuses.push(r.status);
      if (classifyStatus(r.status) === "next-model") break;
    }
    if (mi === 0) primaryStatuses = statuses;
  }

  if (lastFailure) return openRouterErrorStream(lastFailure.r, lastFailure.provider);
  const only = missing ?? providerOfModelId(modelId);
  return errorStream(only === "nvidia"
    ? "Falta una cuenta de NVIDIA. Agrégala en Ajustes › Modelos de IA o elige otro modelo."
    : "Falta una cuenta de OpenRouter. Agrégala en Ajustes › Modelos de IA, o configura OPENROUTER_API_KEY en el servidor.");
}

function errorStream(message: string): Response {
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(answerProblem(message) + ANSWER_DONE));
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" },
  });
}

// ── Shared stream builder ────────────────────────────────────────────────────

/** Sin un solo dato en este tiempo, el modelo se da por colgado. Los que razonan mandan señales mientras piensan. */
const SILENCE_TIMEOUT_MS = 60_000;

function buildStream(
  body: ReadableStream<Uint8Array>,
  conversationId: string,
  keyLabel: string | undefined,
  extraHeaders: Record<string, string>,
  replaceId: string | null,
  opening: string,
) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = body.getReader();
  let answer = "";
  let problem: string | null = null;
  let failed = false;
  // La persona detuvo la respuesta o cerró la pantalla: ya nadie lee, pero lo escrito hasta aquí se guarda.
  let gone = false;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (text: string) => { if (text && !gone) controller.enqueue(encoder.encode(text)); };
      const fail = (message: string) => { failed = true; problem = message; };
      const nextChunk = async () => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const silence = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("silencio")), SILENCE_TIMEOUT_MS); });
        try {
          return await Promise.race([reader.read(), silence]);
        } finally {
          clearTimeout(timer);
        }
      };
      /** Una línea del proveedor. false = no hay que seguir leyendo. */
      const readLine = (line: string): boolean => {
        const trimmedLine = line.trim();
        if (!trimmedLine.startsWith("data:")) return true;
        const data = trimmedLine.slice(5).trim();
        if (data === "[DONE]") return true;
        let json: { error?: { message?: string; code?: number | string }; choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[] };
        try {
          json = JSON.parse(data);
        } catch {
          return true; // línea rota: se salta
        }
        // OpenRouter puede avisar de un error a mitad de la respuesta.
        if (json.error) {
          console.error("[assistant/chat] error dentro de la respuesta:", json.error);
          fail(answer.trim() ? PROBLEM.cut : providerProblem(Number(json.error.code) || 0, "El proveedor de IA"));
          return false;
        }
        const token = json.choices?.[0]?.delta?.content ?? "";
        answer += token;
        send(token);
        if (json.choices?.[0]?.finish_reason === "length") problem = PROBLEM.tooLong;
        return true;
      };

      send((keyLabel ? `\x1b${keyLabel}` : "") + opening);
      try {
        let buffer = "";
        let reading = true;
        while (reading && !gone) {
          const { done, value } = await nextChunk();
          buffer += done ? `${decoder.decode()}\n` : decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) if (reading) reading = readLine(line);
          if (done) break;
        }
      } catch (err) {
        console.error("[assistant/chat] stream read error:", err);
        fail(answer.trim() ? PROBLEM.cut : PROBLEM.silent);
      }
      void reader.cancel().catch(() => {});
      if (gone) failed = true;
      else if (!answer.trim() && !failed) fail(PROBLEM.empty);

      await persistBeforeClosingStream(
        async () => {
          try {
            // Sin texto del modelo no se guarda nada: la pregunta queda sin respuesta y la pantalla ofrece reintentar.
            const stored = answer.trim() ? answerToStore(dropRepeatedCharts(opening + answer), failed, replaceId) : null;
            if (!stored) return;
            await prisma.aiMessage.create({ data: { conversationId, role: "assistant", content: stored.content } });
            if (stored.removeId) await prisma.aiMessage.deleteMany({ where: { id: stored.removeId, conversationId } });
            await prisma.aiConversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
          } catch (dbErr) {
            console.error("[assistant/chat] Failed to save assistant message:", dbErr);
            problem ??= PROBLEM.notSaved;
          }
        },
        () => {
          if (gone) return;
          send((problem ? answerProblem(problem) : "") + ANSWER_DONE);
          controller.close();
        },
      );
    },
    cancel() {
      gone = true;
      void reader.cancel().catch(() => {});
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache", ...extraHeaders },
  });
}
