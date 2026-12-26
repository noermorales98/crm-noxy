/**
 * El equipo del asistente: cada figurita es un agente con una tarea. Aquí vive todo lo que decide quién es quién
 * (nombre, área, figura, ejemplos y el enfoque que se le da al modelo). Datos y reglas puras, sin React ni base.
 *
 * Un agente solo enfoca la conversación: tono, tema y ejemplos. No cambia permisos: las acciones del CRM siguen
 * pidiendo confirmación y el servidor sigue validando cada una igual que con el asistente general.
 */
export const AGENT_IDS = ["agenda", "ventas", "cotizaciones", "contenido", "proyectos", "guia"] as const;
export type AgentId = (typeof AGENT_IDS)[number];

/** Las figuras del equipo (se dibujan en components/ai/AgentFace.tsx). */
export type AgentShape = "flor" | "luna" | "pinchos" | "gota" | "piedra" | "trapecio";

/**
 * Las secciones del resumen del CRM que arma el servidor (src/lib/ai-context.ts y ai-context-modules.ts). Cada agente ve
 * solo las de su área; el encabezado, las instrucciones y el aviso de la Bóveda los ven todos.
 */
export type ContextSection =
  | "contactos"
  | "empresas"
  | "ventas"
  | "tareas"
  | "citas"
  | "clientes"
  | "proyectos"
  | "pipelines"
  | "contenido"
  | "videos"
  | "docs"
  | "cotizaciones";

/** Cómo se dice cada sección a la persona («Puedo ver: …»). */
export const SECTION_LABEL: Record<ContextSection, string> = {
  contactos: "contactos",
  empresas: "empresas",
  ventas: "deals y pipeline",
  tareas: "tareas",
  citas: "citas",
  clientes: "clientes de la agencia",
  proyectos: "proyectos",
  pipelines: "categorías de pipeline",
  contenido: "calendario de contenido",
  videos: "videos",
  docs: "docs",
  cotizaciones: "cotizaciones",
};

export interface Agent {
  id: AgentId;
  /** Su nombre propio, que se cambia aquí: «Sunny». */
  nombre: string;
  /** Su área en una palabra: «Agenda». */
  tarea: string;
  /** Qué hace, en una línea para la persona. */
  descripcion: string;
  figura: AgentShape;
  /** Lo que se le dice al modelo sobre su tarea. */
  enfoque: string;
  ejemplos: readonly string[];
  /** Lo que puede ver del CRM. */
  secciones: readonly ContextSection[];
  /** Lo que va diciendo mientras piensa, antes de las frases generales de espera. */
  frases: readonly string[];
  /** Las pantallas donde sale en la burbuja flotante (la ruta y todo lo que cuelga de ella). */
  pantallas: readonly string[];
}

export const AGENTS: readonly Agent[] = [
  {
    id: "agenda",
    nombre: "Sunny",
    tarea: "Agenda",
    descripcion: "Tus citas de hoy y de la semana, horas libres y quién falta por confirmar.",
    figura: "flor",
    enfoque:
      "Tu tarea es la agenda: citas de hoy y de la semana, horas libres, citas por confirmar, canceladas o que no llegaron. Si la persona quiere cambiar el estado de una cita, propónlo con la acción correspondiente.",
    ejemplos: ["¿Qué citas tengo mañana?", "¿Qué citas faltan por confirmar?", "¿Quién no llegó a su cita esta semana?"],
    secciones: ["citas", "contactos", "tareas"],
    frases: ["Déjame revisar la agenda…", "Buscando tus citas…", "Viendo quién falta por confirmar…"],
    pantallas: ["/appointments", "/appointment-types", "/availability", "/calendario", "/schedule"],
  },
  {
    id: "ventas",
    nombre: "Luna",
    tarea: "Ventas",
    descripcion: "Deals, pipeline y contactos: qué se está estancando y a quién dar seguimiento.",
    figura: "luna",
    enfoque:
      "Tu tarea son las ventas: deals por etapa, deals estancados, contactos y empresas, y a quién conviene escribirle hoy. Si te lo piden, redacta un mensaje de seguimiento breve y amable, sin presionar. Puedes proponer crear o editar deals y contactos con las acciones disponibles.",
    ejemplos: ["¿Qué deals necesitan seguimiento esta semana?", "¿Cuánto hay en cada etapa del pipeline?", "Redacta un seguimiento para mi último deal"],
    secciones: ["ventas", "pipelines", "contactos", "empresas", "tareas", "cotizaciones"],
    frases: ["Revisando tu pipeline…", "Viendo qué deals se estancaron…", "Buscando a quién le toca seguimiento…"],
    pantallas: ["/pipeline", "/contacts", "/companies", "/campaigns", "/forms"],
  },
  {
    id: "cotizaciones",
    nombre: "Penny",
    tarea: "Cotizaciones",
    descripcion: "Cotizaciones enviadas, pagadas y pendientes, y los correos para cerrarlas.",
    figura: "gota",
    enfoque:
      "Tu tarea son las cotizaciones y el correo de venta: cuáles están en borrador, enviadas, aceptadas o pagadas, cuáles no tienen deal, y los correos para darles seguimiento. Los importes siempre con su moneda. Nunca envíes nada sin que la persona confirme la tarjeta de acción.",
    ejemplos: ["¿Qué cotizaciones están enviadas sin respuesta?", "¿Hay cotizaciones pagadas sin deal?", "Redacta un correo para una cotización enviada"],
    secciones: ["cotizaciones", "ventas", "empresas", "contactos", "clientes"],
    frases: ["Revisando las cotizaciones…", "Viendo cuáles ya se pagaron…", "Buscando las que siguen sin respuesta…"],
    pantallas: ["/cotizaciones", "/cotizar", "/emails"],
  },
  {
    id: "contenido",
    nombre: "Ruby",
    tarea: "Contenido",
    descripcion: "Calendario de contenido, videos y redes: qué va atrasado y qué sigue publicar.",
    figura: "piedra",
    enfoque:
      "Tu tarea es el contenido: calendario editorial, piezas atrasadas o por aprobar, videos y redes sociales de los clientes. Propón ideas de piezas concretas cuando te lo pidan, con el cliente y la marca en mente.",
    ejemplos: ["¿Qué contenido va atrasado?", "¿Qué piezas se publican esta semana?", "Dame ideas de contenido para un cliente"],
    secciones: ["contenido", "videos", "clientes", "docs"],
    frases: ["Revisando el calendario de contenido…", "Viendo qué piezas van atrasadas…", "Buscando ideas para tus marcas…"],
    pantallas: ["/contenido", "/videos"],
  },
  {
    id: "proyectos",
    nombre: "Spike",
    tarea: "Proyectos",
    descripcion: "Proyectos, clientes y tareas: qué vence, qué está bloqueado y qué sigue.",
    figura: "pinchos",
    enfoque:
      "Tu tarea son los proyectos, los clientes y las tareas: tareas vencidas o que vencen pronto, avance de cada proyecto y qué está esperando respuesta. Da primero el número o la lista, y luego una línea que lo explique. Puedes proponer crear, editar o completar tareas.",
    ejemplos: ["Resume mis tareas vencidas", "¿Qué proyectos van más atrasados?", "Crea una tarea para dar seguimiento a un cliente"],
    secciones: ["proyectos", "tareas", "clientes", "citas", "contactos", "empresas", "docs"],
    frases: ["Revisando tus tareas…", "Viendo qué vence pronto…", "Juntando el avance de los proyectos…"],
    pantallas: ["/projects", "/proyecto", "/tasks", "/clientes", "/boveda"],
  },
  {
    id: "guia",
    nombre: "Tina",
    tarea: "Guía",
    descripcion: "Cómo se hace algo en el CRM y dónde está cada cosa.",
    figura: "trapecio",
    enfoque:
      "Tu tarea es explicar cómo se usa el CRM: dónde está cada cosa y los pasos para hacerla, paso por paso y con los nombres exactos de los botones. Si algo no existe en el CRM, dilo en vez de inventarlo. No das cifras ni datos de personas: para eso manda con tus compañeros del equipo.",
    ejemplos: ["¿Cómo creo una cotización?", "¿Dónde conecto mi calendario?", "¿Cómo invito a alguien a mi equipo?"],
    secciones: ["docs"],
    frases: ["Buscando en la guía del CRM…", "Viendo dónde está eso…", "Armando los pasos…"],
    pantallas: ["/settings", "/profile", "/kb", "/docs"],
  },
];

const BY_ID = new Map<string, Agent>(AGENTS.map((a) => [a.id, a]));

export const isAgentId = (x: unknown): x is AgentId => typeof x === "string" && BY_ID.has(x);
export const agentById = (id: unknown): Agent | null => (typeof id === "string" ? (BY_ID.get(id) ?? null) : null);

/**
 * Lo que el servidor agrega al prompt cuando la persona habla con un agente. Un id que no existe se ignora (se atiende
 * como asistente general), nunca se inyecta texto que venga del cliente.
 */
export function agentPromptSection(id: unknown): string {
  const a = agentById(id);
  if (!a) return "";
  return `\n\n=== TU ROL EN ESTE CHAT ===\nTe llamas ${a.nombre} y eres la agente de ${a.tarea} del equipo del asistente. ${a.enfoque}\nSolo ves los datos de tu área (${a.secciones.map((x) => SECTION_LABEL[x]).join(", ")}): si te preguntan algo que no está en tus datos, dilo y no lo inventes. Si la pregunta es de otra área, contéstala de todos modos con lo que tengas y menciona con qué compañero del equipo conviene seguir (${AGENTS.filter((x) => x.id !== a.id)
    .map((x) => `${x.nombre} · ${x.tarea}`)
    .join(", ")}).`;
}

/** Frases generales de espera, después de las del agente: «ya casi», «está tardando». */
export const WAIT_PHRASES = ["Un momento, por favor…", "Ya casi lo tengo…", "Un momento más…"] as const;

/** Las frases que va diciendo un agente mientras piensa (las suyas y luego las de espera). */
export const thinkingPhrases = (a: Agent): string[] => [...a.frases, ...WAIT_PHRASES];

/** Cómo empieza cada sección en el resumen del CRM. Los encabezados del resumen clásico van solos en su línea. */
const SECTION_STARTS: { key: ContextSection | "instrucciones" | "boveda"; test: (line: string) => boolean }[] = [
  { key: "contactos", test: (l) => l === "CONTACTOS" },
  { key: "empresas", test: (l) => l === "EMPRESAS" },
  { key: "ventas", test: (l) => l === "VENTAS (PIPELINE)" },
  { key: "tareas", test: (l) => l === "TAREAS" },
  { key: "citas", test: (l) => l === "CITAS PRÓXIMAS" },
  { key: "instrucciones", test: (l) => l === "INSTRUCCIONES" },
  { key: "clientes", test: (l) => l.startsWith("CLIENTES (cartera") },
  { key: "proyectos", test: (l) => l === "PROYECTOS (avance)" },
  { key: "pipelines", test: (l) => l.startsWith("PIPELINE DE VENTAS:") },
  { key: "contenido", test: (l) => l === "GESTIÓN DE CONTENIDO" },
  { key: "videos", test: (l) => l === "VIDEOS Y VIRALIDAD" },
  { key: "docs", test: (l) => l.startsWith("DOCS (base de conocimiento)") },
  { key: "boveda", test: (l) => l.startsWith("BÓVEDA:") },
  { key: "cotizaciones", test: (l) => /^(=== )?COTIZACIONES Y EMPRESAS( ===)?$/.test(l) },
];
const RULE = /^═+$/;

/**
 * Deja en el resumen del CRM solo las secciones del agente. El encabezado (fecha y hora), las instrucciones y el aviso de
 * la Bóveda quedan siempre. Una sección que no se reconoce se queda con la anterior, así un cambio en el resumen nunca
 * deja a un agente sin nada. Sin agente (o con uno que no existe), el resumen pasa entero.
 */
export function scopeCrmContext(summary: string, id: unknown): string {
  const a = agentById(id);
  return a ? keepSections(summary, a.secciones) : summary;
}

/** Deja en el resumen solo las secciones dadas (las de un agente, o las que la persona tiene permiso de abrir). */
export function keepSections(summary: string, sections: Iterable<ContextSection>): string {
  const allowed = new Set<string>([...sections, "instrucciones", "boveda", "inicio"]);
  let current = "inicio";
  const out: string[] = [];
  for (const line of summary.split("\n")) {
    // «--- TAREAS ---» es un encabezado que ya pasó por aquí: se puede recortar por permisos y luego por agente.
    const t = line.trim().replace(/^--- (.+) ---$/, "$1");
    if (RULE.test(t)) continue;
    const start = SECTION_STARTS.find((x) => x.test(t));
    if (start) {
      current = start.key;
      if (allowed.has(current)) out.push("", `--- ${t.replace(/^=+\s*|\s*=+$/g, "")} ---`);
      continue;
    }
    if (allowed.has(current)) out.push(line);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

const under = (path: string, base: string) => path === base || path.startsWith(base + "/");

/**
 * El agente de la burbuja flotante en una pantalla: el que tiene esa ruta (la más larga gana) o, si ninguno, el primero
 * del equipo (Inicio y pantallas sin dueño).
 */
export function agentForPath(path: string): Agent {
  let best: { a: Agent; len: number } | undefined;
  for (const a of AGENTS) for (const p of a.pantallas) if (under(path, p) && (!best || p.length > best.len)) best = { a, len: p.length };
  return best?.a ?? AGENTS[0];
}

/**
 * El agente guardado en una conversación de la base, o null. Lee el campo solo si el registro lo trae: así el código
 * funciona antes de aplicar `prisma/add_conversation_agent.sql` + `prisma generate` (el campo no existe) y después.
 */
export function storedAgentId(conversation: object): AgentId | null {
  const value = "agentId" in conversation ? conversation.agentId : null;
  return isAgentId(value) ? value : null;
}

/** Si la base ya tiene la columna `agentId` (el registro la trae, aunque sea null). */
export function canStoreAgent(conversation: object): boolean {
  return "agentId" in conversation;
}
