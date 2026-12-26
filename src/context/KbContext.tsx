"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { hasPermission } from "@/src/lib/permissions";
import { deleteKbPage, kbRequest, moveKbPage } from "@/src/lib/kb-client";
import { clearKbDraft, clearOldKbDraft } from "@/src/lib/kb-draft";
import { moveBetweenLists, reorderList } from "@/src/lib/kb-tree-dnd";

export interface KbNode {
  id: string;
  title: string;
  emoji: string | null;
  iconColor?: string | null;
  iconBg?: string | null;
  isFolder: boolean;
  _count: { children: number };
}

interface KbContextValue {
  rootPages: KbNode[];
  rootLoading: boolean;
  /** El árbol no se pudo leer (distinto de no tener páginas). */
  rootError: boolean;
  /** Sube cada vez que cambia qué páginas hay o dónde están: las listas la escuchan para releerse. */
  revision: number;
  notifyChanged: () => void;
  /** Páginas quitadas de la vista a la espera de borrarse; todavía se pueden recuperar. */
  hiddenIds: ReadonlySet<string>;
  removeWithUndo: (page: KbRemoval, onFail: () => void, onCommit?: () => void) => void;
  undoRemove: (id: string) => void;
  isExpanded: (id: string) => boolean;
  toggleExpand: (id: string) => Promise<void>;
  ensureExpanded: (ids: string[]) => Promise<void>;
  getChildren: (parentId: string) => KbNode[] | null;
  loadChildren: (parentId: string) => Promise<KbNode[]>;
  refreshRoot: () => Promise<void>;
  invalidateChildren: (parentId: string) => void;
  registerActiveNode: (id: string, el: HTMLElement | null) => void;
  syncTree: (action: KbSyncAction) => Promise<void>;
  movePage: (params: KbMoveParams) => Promise<boolean>;
}

/** `insideIds`: lo que se va con ella. Si no se borra lo de dentro, va vacío. */
export type KbRemoval = { id: string; parentId: string | null; withContents: boolean; insideIds: readonly string[] };

export type KbMoveParams = {
  id: string;
  fromParentId: string | null;
  toParentId: string | null;
  toIndex: number;
};

export type KbSyncAction =
  | { type: "update"; id: string; patch: Partial<Pick<KbNode, "title" | "emoji" | "iconColor" | "iconBg" | "isFolder">> }
  | { type: "create"; parentId: string | null }
  | { type: "delete"; id: string; parentId: string | null };

const STORAGE_KEY = "kb-tree-state";
/** Un poco más que los 6 s del aviso con «Deshacer»: el botón nunca llega tarde. */
const UNDO_MS = 7000;

const KbContext = createContext<KbContextValue | null>(null);

function loadExpandedFromStorage(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const ids = JSON.parse(raw) as string[];
    return new Set(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set();
  }
}

function saveExpandedToStorage(ids: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...ids]));
  } catch {
    /* ignore */
  }
}

export function KbProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const canKb = hasPermission(session?.role, session?.permissions, "kb");
  const [rootPages, setRootPages] = useState<KbNode[]>([]);
  const [rootLoading, setRootLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => loadExpandedFromStorage());
  const [childrenCache, setChildrenCache] = useState<Record<string, KbNode[]>>({});
  const cacheRef = useRef<Record<string, KbNode[]>>({});
  const loadingRef = useRef<Set<string>>(new Set());
  const activeNodeRef = useRef<HTMLElement | null>(null);
  const revealInFlight = useRef<string | null>(null);
  const rootPagesRef = useRef<KbNode[]>([]);

  useEffect(() => {
    rootPagesRef.current = rootPages;
  }, [rootPages]);

  const [rootError, setRootError] = useState(false);
  const [revision, setRevision] = useState(0);
  const notifyChanged = useCallback(() => setRevision((n) => n + 1), []);
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(new Set());
  const hiddenRef = useRef<Set<string>>(new Set());
  const pendingRemovals = useRef(new Map<string, KbRemoval & { timer: ReturnType<typeof setTimeout> }>());

  const persistExpanded = useCallback((next: Set<string>) => {
    setExpandedIds(next);
    saveExpandedToStorage(next);
  }, []);

  const refreshRoot = useCallback(async () => {
    // Sin permiso de Docs no se pide el árbol: el servidor lo rechazaría y la carga de Inicio pagaría la petición.
    if (!canKb) {
      setRootLoading(false);
      return;
    }
    const result = await kbRequest<KbNode[]>("/api/kb", "No se pudo leer Docs");
    if (result.ok) setRootPages(result.data.filter((page) => !hiddenRef.current.has(page.id)));
    setRootError(!result.ok);
    setRootLoading(false);
  }, [canKb]);

  useEffect(() => {
    refreshRoot();
  }, [refreshRoot]);

  const loadChildren = useCallback(async (parentId: string): Promise<KbNode[]> => {
    if (cacheRef.current[parentId]) return cacheRef.current[parentId];
    if (loadingRef.current.has(parentId)) {
      await new Promise((r) => setTimeout(r, 50));
      return cacheRef.current[parentId] ?? [];
    }
    loadingRef.current.add(parentId);
    try {
      const result = await kbRequest<KbNode[]>(`/api/kb?parentId=${parentId}`, "No se pudo leer la carpeta");
      if (!result.ok) return [];
      const data = result.data.filter((page) => !hiddenRef.current.has(page.id));
      cacheRef.current[parentId] = data;
      setChildrenCache({ ...cacheRef.current });
      return data;
    } finally {
      loadingRef.current.delete(parentId);
    }
  }, []);

  const getChildren = useCallback(
    (parentId: string) => childrenCache[parentId] ?? null,
    [childrenCache]
  );

  const invalidateChildren = useCallback((parentId: string) => {
    delete cacheRef.current[parentId];
    setChildrenCache({ ...cacheRef.current });
  }, []);

  const syncTree = useCallback(
    async (action: KbSyncAction) => {
      if (action.type === "update") {
        const { id, patch } = action;
        setRootPages((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
        const next = { ...cacheRef.current };
        let changed = false;
        for (const key of Object.keys(next)) {
          const idx = next[key].findIndex((c) => c.id === id);
          if (idx >= 0) {
            next[key] = [...next[key]];
            next[key][idx] = { ...next[key][idx], ...patch };
            changed = true;
          }
        }
        if (changed) {
          cacheRef.current = next;
          setChildrenCache(next);
        }
        return;
      }

      if (action.type === "delete") {
        const { id, parentId } = action;
        setRootPages((prev) => prev.filter((p) => p.id !== id));
        const next = { ...cacheRef.current };
        for (const key of Object.keys(next)) {
          next[key] = next[key].filter((c) => c.id !== id);
        }
        delete next[id];
        cacheRef.current = next;
        setChildrenCache(next);
        if (parentId) {
          invalidateChildren(parentId);
          if (expandedIds.has(parentId)) await loadChildren(parentId);
        }
        await refreshRoot();
        notifyChanged();
        return;
      }

      // create
      await refreshRoot();
      if (action.parentId) {
        invalidateChildren(action.parentId);
        if (expandedIds.has(action.parentId)) await loadChildren(action.parentId);
      }
      notifyChanged();
    },
    [expandedIds, invalidateChildren, loadChildren, refreshRoot, notifyChanged]
  );

  const syncTreeRef = useRef(syncTree);
  useEffect(() => {
    syncTreeRef.current = syncTree;
  }, [syncTree]);

  const setHidden = useCallback(({ id, insideIds }: KbRemoval, hidden: boolean) => {
    for (const each of [id, ...insideIds]) {
      if (hidden) hiddenRef.current.add(each);
      // Lo que se quitó por su cuenta y aún espera sigue fuera de la vista.
      else if (each === id || !pendingRemovals.current.has(each)) hiddenRef.current.delete(each);
    }
    setHiddenIds(new Set(hiddenRef.current));
  }, []);

  const bringBack = useCallback(
    async (page: KbRemoval) => {
      setHidden(page, false);
      await syncTreeRef.current({ type: "create", parentId: page.parentId });
    },
    [setHidden]
  );

  const removeWithUndo = useCallback(
    (page: KbRemoval, onFail: () => void, onCommit?: () => void) => {
      const { id, parentId, withContents, insideIds } = page;
      if (pendingRemovals.current.has(id)) return;
      setHidden(page, true);
      setRootPages((prev) => prev.filter((p) => p.id !== id));
      for (const key of Object.keys(cacheRef.current)) {
        cacheRef.current[key] = cacheRef.current[key].filter((c) => c.id !== id);
      }
      setChildrenCache({ ...cacheRef.current });
      const timer = setTimeout(async () => {
        pendingRemovals.current.delete(id);
        onCommit?.();
        const result = await deleteKbPage(id, withContents);
        // Un 404 es que ya no estaba: para quien borra, es lo mismo.
        if (result.ok || result.status === 404) {
          for (const each of [id, ...insideIds]) {
            clearKbDraft(each);
            clearOldKbDraft(each);
          }
          await syncTreeRef.current({ type: "delete", id, parentId });
          setHidden(page, false);
        } else {
          await bringBack(page);
          onFail();
        }
      }, UNDO_MS);
      pendingRemovals.current.set(id, { ...page, timer });
    },
    [bringBack, setHidden]
  );

  const undoRemove = useCallback(
    (id: string) => {
      const pending = pendingRemovals.current.get(id);
      if (!pending) return;
      clearTimeout(pending.timer);
      pendingRemovals.current.delete(id);
      void bringBack(pending);
    },
    [bringBack]
  );

  // Si se cierra la pestaña antes de que pase el plazo, el borrado confirmado se envía igual.
  useEffect(() => {
    const pendingMap = pendingRemovals.current;
    const flush = () => {
      for (const [id, pending] of pendingMap) {
        clearTimeout(pending.timer);
        void deleteKbPage(id, pending.withContents, true);
      }
      pendingMap.clear();
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  const refreshParents = useCallback(
    async (parentIds: (string | null)[]) => {
      const unique = [...new Set(parentIds.filter((p): p is string => p !== null))];
      await refreshRoot();
      for (const pid of unique) {
        invalidateChildren(pid);
        if (expandedIds.has(pid)) await loadChildren(pid);
      }
    },
    [expandedIds, invalidateChildren, loadChildren, refreshRoot]
  );

  const movePage = useCallback(
    async ({ id, fromParentId, toParentId, toIndex }: KbMoveParams): Promise<boolean> => {
      const readList = (parentId: string | null) =>
        parentId === null ? rootPagesRef.current : cacheRef.current[parentId] ?? [];

      const applyLocal = () => {
        // Por identidad y no por posición: entre soltar y mover (una pregunta, un reintento) la lista pudo cambiar.
        const fromIndex = readList(fromParentId).findIndex((page) => page.id === id);
        if (fromIndex < 0) return;
        if (fromParentId === toParentId) {
          const reordered = reorderList(readList(fromParentId), fromIndex, toIndex);
          if (fromParentId === null) {
            setRootPages(reordered);
          } else {
            cacheRef.current[fromParentId] = reordered;
            setChildrenCache({ ...cacheRef.current });
          }
          return;
        }

        const { from, to } = moveBetweenLists(
          readList(fromParentId),
          readList(toParentId),
          fromIndex,
          toIndex
        );

        if (fromParentId === null) setRootPages(from);
        else cacheRef.current[fromParentId] = from;

        if (toParentId === null) setRootPages(to);
        else cacheRef.current[toParentId] = to;

        setChildrenCache({ ...cacheRef.current });
      };

      applyLocal();

      if (toParentId && toParentId !== fromParentId) {
        setExpandedIds((prev) => {
          const next = new Set(prev);
          next.add(toParentId);
          saveExpandedToStorage(next);
          return next;
        });
      }

      const result = await moveKbPage(id, toParentId, toIndex);
      if (!result.ok) {
        await refreshParents([fromParentId, toParentId]);
        return false;
      }
      if (toParentId && toParentId !== fromParentId) {
        invalidateChildren(toParentId);
        await loadChildren(toParentId);
      }
      if (fromParentId && fromParentId !== toParentId) {
        invalidateChildren(fromParentId);
        await loadChildren(fromParentId);
      }
      notifyChanged();
      return true;
    },
    [invalidateChildren, loadChildren, refreshParents, notifyChanged]
  );

  const ensureExpanded = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      setExpandedIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.add(id));
        saveExpandedToStorage(next);
        return next;
      });
      for (const id of ids) {
        await loadChildren(id);
      }
    },
    [loadChildren]
  );

  const toggleExpand = useCallback(
    async (id: string) => {
      if (expandedIds.has(id)) {
        const next = new Set(expandedIds);
        next.delete(id);
        persistExpanded(next);
        return;
      }
      await loadChildren(id);
      persistExpanded(new Set([...expandedIds, id]));
    },
    [expandedIds, loadChildren, persistExpanded]
  );

  const isExpanded = useCallback((id: string) => expandedIds.has(id), [expandedIds]);

  const registerActiveNode = useCallback(
    (id: string, el: HTMLElement | null) => {
      if (pathname === `/kb/${id}` && el) activeNodeRef.current = el;
    },
    [pathname]
  );

  const revealActivePage = useCallback(
    async (pageId: string) => {
      if (revealInFlight.current === pageId) return;
      revealInFlight.current = pageId;
      try {
        const result = await kbRequest<{ ancestorIds?: string[] }>(`/api/kb/${pageId}`, "No se pudo leer la página");
        if (!result.ok) return;
        const ancestorIds = result.data.ancestorIds ?? [];
        await ensureExpanded(ancestorIds);
        requestAnimationFrame(() => {
          const el = activeNodeRef.current;
          if (!el) return;
          const rect = el.getBoundingClientRect();
          // Skip when the tree lives in a closed/off-screen mobile drawer —
          // scrollIntoView would otherwise disturb document scroll ancestors.
          if (rect.width === 0 && rect.height === 0) return;
          if (rect.right < 0 || rect.left > window.innerWidth) return;
          el.scrollIntoView({ block: "nearest", behavior: "smooth" });
        });
      } finally {
        revealInFlight.current = null;
      }
    },
    [ensureExpanded]
  );

  useEffect(() => {
    const match = pathname.match(/^\/kb\/([^/]+)$/);
    if (match?.[1]) revealActivePage(match[1]);
  }, [pathname, revealActivePage]);

  return (
    <KbContext.Provider
      value={{
        rootPages,
        rootLoading,
        rootError,
        revision,
        notifyChanged,
        hiddenIds,
        removeWithUndo,
        undoRemove,
        isExpanded,
        toggleExpand,
        ensureExpanded,
        getChildren,
        loadChildren,
        refreshRoot,
        invalidateChildren,
        registerActiveNode,
        syncTree,
        movePage,
      }}
    >
      {children}
    </KbContext.Provider>
  );
}

export function useKbContext() {
  const ctx = useContext(KbContext);
  if (!ctx) throw new Error("useKbContext must be used within KbProvider");
  return ctx;
}

export function useOptionalKbContext() {
  return useContext(KbContext);
}
