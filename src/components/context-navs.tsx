"use client";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Building04Icon, InboxIcon, Add01Icon, Archive01Icon, SentIcon, SpamIcon, PencilEdit01Icon, Search01Icon, Settings01Icon, Delete01Icon, File02Icon, AtIcon, MailsIcon, PinIcon, PinOffIcon, Tick02Icon, Clock01Icon } from "@hugeicons/core-free-icons";
import { useOptionalEmailContext } from "@/src/context/EmailContext";
import { useAssistantConversations } from "@/src/components/useAssistantConversations";
import { Blobatar } from "@blobatar/react";
import { chatBlobSeed } from "@/src/lib/chat-blob";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { storedChatAgent } from "@/src/lib/chat-agent";
import { agentById } from "@/src/lib/ai-agents";
import { AgentFace } from "@/src/components/ai/AgentFace";
import { ActionMenu, type ActionMenuItem } from "@/src/components/ui";
import { usePinnedChats } from "@/src/hooks/usePinnedChats";
import { filterConversations, groupConversationsByDay, repeatedTitles, scheduledTitle, shortWhen, splitPinned, type AiConversation } from "@/src/components/assistant-conversation-list-state";
import { ICON_SIZE, ICON_IDLE, branchActionClass, sectionLabelClass, navItemClass, rowClass, CountBadge, NavLeaf, CappedList } from "@/src/components/sidebar-parts";

// ─── Rama: Correo ──────────────────────────────────────────────────────────────

type EmailCompany = { id: string; name: string; smtpHost: string | null; imapHost: string | null };

const EMAIL_FOLDERS = [
  { key: "inbox" as const, label: "Entrada", icon: InboxIcon },
  { key: "sent" as const, label: "Enviados", icon: SentIcon },
  { key: "drafts" as const, label: "Borradores", icon: File02Icon },
  { key: "archived" as const, label: "Archivados", icon: Archive01Icon },
  { key: "spam" as const, label: "Spam", icon: SpamIcon },
];

export function MailNav({ onNavigate }: { onNavigate?: () => void }) {
  const emailCtx = useOptionalEmailContext();
  const pathname = usePathname() ?? "/";
  const [loaded, setLoaded] = useState<EmailCompany[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");

  const load = useCallback(() => {
    setLoadState("loading");
    fetch("/api/companies")
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((data: EmailCompany[]) => {
        setLoaded(data);
        setLoadState("ready");
      })
      .catch(() => setLoadState("error"));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // En Correo manda la lista de la pantalla: al conectar o quitar una cuenta, la barra cambia con ella.
  const source = emailCtx?.companies.length ? emailCtx.companies : loaded;
  const companies = source.filter((c) => c.smtpHost || c.imapHost);

  const isOnEmail = pathname.startsWith("/emails");
  const activeFolder: string | null = isOnEmail
    ? (emailCtx?.folder ??
      (pathname.includes("box=sent") ? "sent" : pathname.includes("box=drafts") ? "drafts" : pathname.includes("box=archived") ? "archived" : pathname.includes("box=spam") ? "spam" : "inbox"))
    : null;
  const selectedCompanyId = emailCtx?.selectedCompanyId ?? null;
  // Con una cuenta elegida, la cifra de Entrada es la de esa cuenta: la misma que enseña la lista.
  const unreadOf = (companyId: string) => emailCtx?.unreadByCompany[companyId] ?? 0;
  const unreadCount = isOnEmail && selectedCompanyId ? unreadOf(selectedCompanyId) : emailCtx?.unreadCount ?? 0;

  return (
    <div data-mail className="flex flex-col">
      {isOnEmail && emailCtx ? (
        <button type="button" onClick={emailCtx.onCompose} className={`${branchActionClass} mb-1 lg:mb-3`}>
          <HugeiconsIcon icon={PencilEdit01Icon} size={ICON_SIZE} aria-hidden="true" />
          Redactar
        </button>
      ) : (
        <Link href="/emails?nuevo=correo" onClick={onNavigate} className={`${branchActionClass} mb-1 lg:mb-3`}>
          <HugeiconsIcon icon={PencilEdit01Icon} size={ICON_SIZE} aria-hidden="true" />
          Redactar
        </Link>
      )}

      {EMAIL_FOLDERS.map((f) => {
        const isActive = activeFolder === f.key;
        const cls = navItemClass(isActive);
        const inner = (
          <>
            <HugeiconsIcon icon={f.icon} size={ICON_SIZE} aria-hidden="true" className={isActive ? "shrink-0" : ICON_IDLE} />
            <span className="min-w-0 flex-1 truncate">{f.label}</span>
            {f.key === "inbox" && <CountBadge count={unreadCount} label={`${unreadCount} correos sin leer`} />}
          </>
        );
        // Siempre un enlace real (se puede abrir en otra pestaña o copiar); en Correo, además, cambia la carpeta al momento.
        return (
          <Link
            key={f.key}
            href={`/emails?box=${f.key}`}
            aria-current={isActive ? "page" : undefined}
            onClick={(event) => {
              if (isOnEmail && emailCtx && !event.metaKey && !event.ctrlKey && !event.shiftKey) emailCtx.setFolder(f.key);
              onNavigate?.();
            }}
            className={cls}
          >
            {inner}
          </Link>
        );
      })}
      {/* No es una carpeta: envíos masivos, en su propia pantalla. */}
      <div className="mt-2 border-t border-line pt-2">
        <NavLeaf
          href="/campaigns"
          label="Campañas"
          icon={MailsIcon}
          isActive={pathname === "/campaigns" || pathname.startsWith("/campaigns/")}
          onChoose={onNavigate}
        />
      </div>

      <p className={sectionLabelClass}>Cuentas</p>
      {loadState === "loading" && companies.length === 0 ? (
        <div aria-hidden="true" className="flex flex-col gap-0 px-3 py-1">
          {[0, 1].map((i) => (
            <span key={i} className="my-[9px] h-3 w-32 rounded-sm bg-line" />
          ))}
          <span role="status" className="sr-only">Cargando cuentas de correo</span>
        </div>
      ) : loadState === "error" && companies.length === 0 ? (
        <p role="status" className="px-3 py-2 text-xs text-text-secondary-strong">
          No se pudieron cargar las cuentas.{" "}
          <button type="button" onClick={load} className="min-h-11 font-medium text-text-primary underline-offset-2 hover:underline">
            Reintentar
          </button>
        </p>
      ) : companies.length === 0 ? (
        <p className="px-3 py-2 text-xs text-text-secondary-strong">Aún no hay cuentas. Conecta una para recibir y enviar.</p>
      ) : (
        <>
          {isOnEmail && emailCtx ? (
            <button
              type="button"
              onClick={() => {
                emailCtx.setSelectedCompanyId(null);
                onNavigate?.();
              }}
              aria-pressed={selectedCompanyId === null}
              className={navItemClass(false)}
            >
              <HugeiconsIcon icon={Building04Icon} size={ICON_SIZE} aria-hidden="true" className={ICON_IDLE} />
              <span className="min-w-0 flex-1 truncate">Todas</span>
              {selectedCompanyId === null && <HugeiconsIcon icon={Tick02Icon} size={14} aria-hidden="true" className="shrink-0 text-[var(--nav-active-ink)]" />}
            </button>
          ) : null}
          <CappedList
            items={companies}
            noun="todas"
            render={(company) => {
              const isSelected = isOnEmail && selectedCompanyId === company.id;
              const inner = (
                <>
                  <HugeiconsIcon
                    icon={AtIcon}
                    size={ICON_SIZE}
                    aria-hidden="true"
                    className={ICON_IDLE}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{company.name}</span>
                  </span>
                  {!company.imapHost && (
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-warning-soft px-1.5 text-xs font-medium text-warning">Solo envía</span>
                  )}
                  {!company.smtpHost && (
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-warning-soft px-1.5 text-xs font-medium text-warning">Solo recibe</span>
                  )}
                  {companies.length > 1 && <CountBadge count={unreadOf(company.id)} label={`${unreadOf(company.id)} correos sin leer`} />}
                  {isSelected && <HugeiconsIcon icon={Tick02Icon} size={14} aria-hidden="true" className="shrink-0 text-[var(--nav-active-ink)]" />}
                </>
              );
              return (
                <div key={company.id} className="group relative">
                  {isOnEmail && emailCtx ? (
                    <button
                      type="button"
                      onClick={() => {
                        emailCtx.setSelectedCompanyId(company.id);
                        onNavigate?.();
                      }}
                      aria-pressed={isSelected}
                      className={navItemClass(false, "pr-11")}
                    >
                      {inner}
                    </button>
                  ) : (
                    <Link href={`/emails?company=${company.id}`} onClick={onNavigate} className={navItemClass(false)}>
                      {inner}
                    </Link>
                  )}
                  {isOnEmail && emailCtx?.onOpenConfig && (
                    <button
                      type="button"
                      onClick={() => emailCtx.onOpenConfig(company)}
                      aria-label={`Configurar la cuenta de correo de ${company.name}`}
                      title="Configurar la cuenta de correo"
                      className="absolute right-0 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-control text-text-secondary-strong outline-none transition-colors duration-150 hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus motion-reduce:transition-none lg:size-9"
                    >
                      <HugeiconsIcon icon={Settings01Icon} size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            }}
          />
        </>
      )}
      {isOnEmail && emailCtx && loadState !== "loading" ? (
        <button type="button" onClick={() => { emailCtx.onOpenConfig(null); onNavigate?.(); }} className={`${navItemClass(false)} text-text-secondary-strong`}>
          <HugeiconsIcon icon={Add01Icon} size={ICON_SIZE} aria-hidden="true" className={ICON_IDLE} />
          <span className="min-w-0 flex-1 truncate">Conectar cuenta</span>
        </button>
      ) : null}
    </div>
  );
}

// ─── Rama: Asistente ───────────────────────────────────────────────────────────

const HISTORY_CAP = 8;
/** Con menos chats que esto, buscar estorba más de lo que ayuda. */
const SEARCH_FROM = 6;

/** Agente de un chat. El de la base manda; localStorage cubre los chats creados antes de guardarlo en el servidor. */
const agentOf = (conv: { id: string; agentId?: string | null }) => agentById(conv.agentId) ?? agentById(storedChatAgent(conv.id));

/** Chats cuyo contenido menciona lo buscado. Se pregunta al servidor al dejar de escribir y desde 3 letras. */
function useContentMatches(query: string): { ids: string[]; searching: boolean } {
  const q = query.trim();
  const [found, setFound] = useState<{ q: string; ids: string[] }>({ q: "", ids: [] });
  useEffect(() => {
    if (q.length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/assistant/conversations/search?q=${encodeURIComponent(q)}`, { signal: controller.signal, cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<unknown>) : []))
        // Si falla, quedan los resultados por nombre, que no dependen de la red.
        .catch(() => [])
        .then((ids) => { if (!controller.signal.aborted) setFound({ q, ids: Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [] }); });
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [q]);
  if (q.length < 3) return { ids: [], searching: false };
  return found.q === q ? { ids: found.ids, searching: false } : { ids: [], searching: true };
}

export function AssistantNav() {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const { data: session } = useSession();
  const {
    status: conversationStatus,
    conversations,
    hasSnapshot: hasConversationSnapshot,
    refresh: refreshConversations,
  } = useAssistantConversations(Boolean(session?.user));
  const { confirm } = useConfirm();
  const { addToast } = useToast();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  // Escape quita el campo y el navegador puede avisar de «salió del campo»: sin esto, cancelar guardaba.
  const cancelledRename = useRef(false);
  const [query, setQuery] = useState("");
  const { pinned, toggle: togglePin } = usePinnedChats();
  const [showAll, setShowAll] = useState(false);

  // Borrar pide confirmación en un popup (el mismo de toda la app), no en la fila.
  const deleteConv = async (conv: AiConversation) => {
    const ok = await confirm({
      title: "Eliminar chat",
      description: `Se borrará «${conv.title}» con todos sus mensajes. Esto no se puede deshacer.`,
      confirmText: "Eliminar",
      cancelText: "Cancelar",
      variant: "danger",
    });
    if (!ok) return;
    await removeConv(conv);
  };
  const removeConv = async (conv: AiConversation) => {
    const res = await fetch(`/api/assistant/conversations/${conv.id}`, { method: "DELETE" }).catch(() => null);
    // 404: ya no existía (otra pestaña); la lista se pone al día y no hay nada que lamentar.
    if (!res?.ok && res?.status !== 404) {
      addToast(`No se pudo eliminar «${conv.title}».`, "error", { label: "Reintentar", onClick: () => void removeConv(conv) });
      return;
    }
    void refreshConversations();
    if (pathname === `/assistant/${conv.id}`) router.push("/assistant/new");
  };

  const startRename = (conv: AiConversation) => {
    cancelledRename.current = false;
    setRenamingId(conv.id);
    setRenameValue(conv.title);
  };
  const saveRename = () => {
    const conv = conversations.find((c) => c.id === renamingId);
    const title = renameValue.trim();
    setRenamingId(null);
    if (cancelledRename.current || !conv || !title || title === conv.title) return;
    void renameTo(conv, title);
  };
  const renameTo = async (conv: AiConversation, title: string) => {
    const res = await fetch(`/api/assistant/conversations/${conv.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }).catch(() => null);
    if (!res?.ok) {
      addToast(`No se pudo guardar el nombre «${title}».`, "error", { label: "Reintentar", onClick: () => void renameTo(conv, title) });
      return;
    }
    void refreshConversations();
  };

  const menuItems = (conv: AiConversation): ActionMenuItem[] => [
    { key: "pin", label: pinned.includes(conv.id) ? "Desanclar" : "Anclar", icon: pinned.includes(conv.id) ? PinOffIcon : PinIcon, onSelect: () => togglePin(conv.id) },
    { key: "rename", label: "Renombrar", icon: PencilEdit01Icon, onSelect: () => startRename(conv) },
    { key: "delete", label: "Eliminar", icon: Delete01Icon, tone: "danger", onSelect: () => void deleteConv(conv) },
  ];

  // Buscando: una sola lista con todo lo que coincide. Si no, los anclados arriba y el resto por día y por mes.
  const { ids: contentIds, searching } = useContentMatches(query);
  const isSearching = query.trim().length > 0;
  const results = isSearching
    ? filterConversations(conversations, query, (c) => { const a = agentOf(c); return a ? `${a.nombre} ${a.tarea}` : "asistente"; }, contentIds)
    : [];
  const { pinned: pinnedList, rest } = splitPinned(conversations, pinned);
  const visible = showAll ? rest : rest.slice(0, HISTORY_CAP);
  const groups: Array<{ label: string; conversations: AiConversation[] }> = isSearching
    ? results.length ? [{ label: results.length === 1 ? "1 resultado" : `${results.length} resultados`, conversations: results }] : []
    : [...(pinnedList.length ? [{ label: "Anclados", conversations: pinnedList }] : []), ...groupConversationsByDay(visible)];
  const repeated = repeatedTitles(conversations);

  return (
    <div className="flex flex-col">
      <Link href="/assistant/new" prefetch className={branchActionClass} aria-current={pathname === "/assistant/new" ? "page" : undefined}>
        <HugeiconsIcon icon={Add01Icon} size={ICON_SIZE} aria-hidden="true" />
        Nuevo
      </Link>

      {conversations.length >= SEARCH_FROM && (
        <div className="relative mt-2">
          <HugeiconsIcon icon={Search01Icon} size={ICON_SIZE} aria-hidden="true" className="pointer-events-none absolute left-[var(--sb-inset)] top-1/2 -translate-y-1/2 text-text-secondary-strong" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape" && query) { e.preventDefault(); e.stopPropagation(); setQuery(""); } }}
            placeholder="Buscar en tus chats"
            aria-label="Buscar en tus chats por nombre, agente o contenido"
            className="min-h-11 w-full rounded-control border border-line bg-transparent pl-[calc(var(--sb-inset)+var(--sb-gap)+16px)] pr-2 text-base text-text-primary placeholder:text-text-secondary-strong lg:min-h-10! lg:text-sm"
          />
        </div>
      )}

      <div
        role="region"
        aria-label="Historial de conversaciones"
        aria-busy={conversationStatus === "loading" || conversationStatus === "refreshing"}
      >
        {conversationStatus === "loading" ? (
          <>
            <span role="status" className="sr-only">Cargando historial de conversaciones</span>
            <div className="flex flex-col px-3 py-1" aria-hidden="true">
              {[0, 1, 2].map((row) => (
                <span key={row} className="my-4 h-3 w-36 rounded-sm bg-line" />
              ))}
            </div>
          </>
        ) : conversationStatus === "error" && !hasConversationSnapshot ? (
          <p role="status" className="px-3 py-2 text-xs text-text-secondary-strong">
            No se pudo cargar el historial.{" "}
            <button
              type="button"
              onClick={() => void refreshConversations()}
              className="min-h-11 font-medium text-text-primary underline-offset-2 hover:underline"
            >
              Reintentar
            </button>
          </p>
        ) : conversationStatus === "ready" && conversations.length === 0 ? (
          <p className="px-3 py-2 text-xs text-text-secondary-strong">Aún no hay conversaciones. Empieza una con el asistente.</p>
        ) : (
          <>
            {conversationStatus === "refreshing" && (
              <span role="status" className="sr-only">Actualizando historial de conversaciones</span>
            )}
            {conversationStatus === "error" && hasConversationSnapshot && (
              <p role="status" className="px-3 pb-1 pt-2 text-xs text-text-secondary-strong">
                No se pudo actualizar el historial. Se muestran los datos anteriores.
              </p>
            )}
            {groups.map((group) => (
              <div key={group.label}>
                <p className={sectionLabelClass}>{group.label}</p>
                {group.conversations.map((conv) => {
                  const { scheduled, title } = scheduledTitle(conv.title);
                  const isActive = pathname === `/assistant/${conv.id}`;
                  return (
                    <div key={conv.id} className="group relative">
                      {renamingId === conv.id ? (
                        <div className="flex items-center gap-2 px-3 py-1.5">
                          <ChatAvatar id={conv.id} agentId={conv.agentId} />
                          <input
                            autoFocus
                            value={renameValue}
                            maxLength={60}
                            aria-label="Nuevo nombre del chat"
                            onChange={(e) => setRenameValue(e.target.value)}
                            onFocus={(e) => e.currentTarget.select()}
                            onBlur={saveRename}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") e.currentTarget.blur();
                              else if (e.key === "Escape") {
                                e.preventDefault();
                                cancelledRename.current = true;
                                setRenamingId(null);
                              }
                            }}
                            className="min-h-9 min-w-0 flex-1 rounded-control border border-line bg-surface-elevated px-2 text-sm text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-focus"
                          />
                        </div>
                      ) : (
                        <Link
                          href={`/assistant/${conv.id}`}
                          aria-current={isActive ? "page" : undefined}
                          className={navItemClass(isActive, "pr-11 lg:pr-3 lg:group-focus-within:pr-11 lg:group-hover:pr-11")}
                        >
                          <ChatAvatar id={conv.id} agentId={conv.agentId} />
                          <span className="min-w-0 flex-1 truncate" title={title}>{title}</span>
                          {scheduled && <HugeiconsIcon icon={Clock01Icon} size={14} className="shrink-0 text-text-secondary-strong" aria-label="Programado" />}
                          {repeated.has(conv.id) && <span className="shrink-0 text-xs text-text-secondary-strong tabular-nums">{shortWhen(conv.updatedAt)}</span>}
                        </Link>
                      )}
                      {renamingId === conv.id ? null : (
                        <div className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover:opacity-100 has-[[aria-expanded=true]]:opacity-100 motion-reduce:transition-none max-lg:opacity-100">
                          <ActionMenu portal label={`Acciones del chat «${conv.title}»`} items={menuItems(conv)} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
            {isSearching && results.length === 0 && (
              <p role="status" className="px-3 py-3 text-xs text-text-secondary-strong">{searching ? "Buscando…" : `Ningún chat con «${query.trim()}».`}</p>
            )}
            {!isSearching && rest.length > HISTORY_CAP && (
              <button
                type="button"
                aria-expanded={showAll}
                onClick={() => setShowAll((v) => !v)}
                className={`${rowClass(false)} text-text-secondary-strong`}
              >
                {showAll ? "Ver menos" : `Ver todas (${rest.length})`}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/**
 * La carita de un chat en el historial: la figura de su agente o, si es del asistente general, su criatura. Ocupa la
 * misma casilla de 16px que los iconos del menú, así su centro cae en el eje (--sb-spine) y el título arranca donde
 * arrancan los demás; la cara mide 20px y sobresale por igual a cada lado.
 */
function ChatAvatar({ id, agentId }: { id: string; agentId?: string | null }) {
  const agent = agentOf({ id, agentId });
  return (
    <span className="block size-4 shrink-0" title={agent ? `${agent.nombre} · ${agent.tarea}` : undefined}>
      {agent ? <AgentFace shape={agent.figura} className="!block -m-0.5 size-5" /> : <span className="-m-0.5 block size-5" aria-hidden><Blobatar name={chatBlobSeed(id)} size={20} /></span>}
      {agent && <span className="sr-only">{agent.nombre}: </span>}
    </span>
  );
}
