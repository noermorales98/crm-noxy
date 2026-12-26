"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { sileo } from "sileo";
import { notificationIdsSeenAt } from "@/src/lib/notification-seen";
import { teamNoticeEntity } from "@/src/lib/team-notice";

// ── Types ────────────────────────────────────────────────────────────────────

export type NotificationType = "NEW_EMAIL" | "NEW_CONTACT" | "NEW_FORM_LEAD" | "DIGEST_ERROR";

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  isRead: boolean;
  entityId: string | null;
  createdAt: string;
}

interface NotificationContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  markAsRead: (id: string) => void;
  /** Refleja avisos que el servidor ya marcó como leídos (p. ej. al abrir su correo). */
  syncSeen: (ids: string[] | undefined) => void;
  markAllAsRead: () => void;
  deleteNotification: (id: string) => void;
  clearAll: () => void;
  refresh: () => void;
}

// ── Config ───────────────────────────────────────────────────────────────────

const POLL_INTERVAL = 30_000;
/** Id propio del aviso emergente: permite cerrarlo sin tocar los mensajes de otras acciones. */
const TOAST_ID = "crm-notification";

function displayNotificationToasts(
  notifications: AppNotification[],
  markAsRead: (id: string) => void
) {
  for (const n of notifications) {
    // sileo acepta `id` aunque sus tipos no lo declaren.
    const identity = { id: TOAST_ID };
    if (n.link) {
      sileo.action({
        ...identity,
        title: n.title,
        description: n.body ?? undefined,
        position: "top-center",
        duration: 6000,
        button: {
          title: "Ver",
          onClick: () => {
            markAsRead(n.id);
            window.location.href = n.link!;
          },
        },
      });
    } else {
      sileo.info({
        ...identity,
        title: n.title,
        description: n.body ?? undefined,
        position: "top-center",
        duration: 6000,
      });
    }
  }
}

// ── Context ───────────────────────────────────────────────────────────────────

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  const pathname = usePathname();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const lastFetchAtRef = useRef<string | null>(null);
  const initialLoadDone = useRef(false);
  const hiddenQueueRef = useRef<AppNotification[]>([]);
  const markAsReadRef = useRef<(id: string) => void>(() => {});
  const notificationsRef = useRef<AppNotification[]>([]);
  const toastNotificationIdRef = useRef<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  const showToasts = useCallback((items: AppNotification[]) => {
    const pending = items.filter((n) => !n.isRead);
    if (pending.length === 0) return;
    // Comparten hueco: el que queda a la vista es el último.
    toastNotificationIdRef.current = pending[pending.length - 1].id;
    displayNotificationToasts(pending, (id) => markAsReadRef.current(id));
  }, []);

  const syncSeen = useCallback((ids: string[] | undefined) => {
    if (!ids?.length) return;
    const seen = new Set(ids);
    setNotifications((prev) => prev.map((n) => (seen.has(n.id) ? { ...n, isRead: true } : n)));
    setUnreadCount((c) => Math.max(0, c - seen.size));
    hiddenQueueRef.current = hiddenQueueRef.current.filter((n) => !seen.has(n.id));
    if (toastNotificationIdRef.current && seen.has(toastNotificationIdRef.current)) {
      toastNotificationIdRef.current = null;
      sileo.dismiss(TOAST_ID);
    }
  }, []);

  const markAsRead = useCallback(async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
    await fetch(`/api/notifications/${id}`, { method: "PATCH" }).catch(() => {});
  }, []);

  // La ref se actualiza después de pintar (no durante el render); la leen los avisos emergentes al pulsarlos.
  useEffect(() => {
    markAsReadRef.current = markAsRead;
  }, [markAsRead]);

  const fetchNotifications = useCallback(
    async (detectNew = false) => {
      if (!session?.user) return;
      try {
        const pollStart = new Date().toISOString();

        const url =
          detectNew && lastFetchAtRef.current
            ? `/api/notifications?since=${encodeURIComponent(lastFetchAtRef.current)}`
            : "/api/notifications";

        const res = await fetch(url);
        if (!res.ok) {
          if (res.status === 503) {
            try {
              const body = await res.json();
              if (body?.code === "DB_UNAVAILABLE" && typeof window !== "undefined") {
                window.dispatchEvent(
                  new CustomEvent("crm:db-unavailable", {
                    detail: { message: body.error as string | undefined },
                  }),
                );
              }
            } catch {
              // ignore JSON parse errors
            }
          }
          return;
        }
        const data = await res.json();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("crm:db-available"));
        }

        const incoming: AppNotification[] = data.notifications ?? [];

        if (detectNew) {
          lastFetchAtRef.current = pollStart;

          if (initialLoadDone.current && incoming.length > 0) {
            setNotifications((prev) => {
              const existingIds = new Set(prev.map((n) => n.id));
              const fresh = incoming.filter((n) => !existingIds.has(n.id));
              return [...fresh, ...prev].slice(0, 50);
            });

            if (typeof document !== "undefined" && document.visibilityState === "visible") {
              // El aviso que mandas tú no te salta a ti: ya viste la confirmación.
              const own = teamNoticeEntity(session.user.id ?? "");
              showToasts(incoming.filter((n) => n.entityId !== own));
            } else {
              hiddenQueueRef.current = [
                ...hiddenQueueRef.current,
                ...incoming,
              ].slice(-5);
            }
          }
        } else {
          setNotifications(incoming);
          lastFetchAtRef.current = pollStart;
          initialLoadDone.current = true;
          setLoaded(true);
        }

        setUnreadCount(data.unreadCount ?? 0);
      } catch {
        // silently ignore network errors
      }
    },
    [session, showToasts]
  );

  useEffect(() => {
    if (!session?.user) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de red: el estado cambia al llegar la respuesta, no durante el efecto.
    void fetchNotifications(false);
  }, [session, fetchNotifications]);

  useEffect(() => {
    if (!session?.user) return;

    let intervalId: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      if (intervalId) return;
      intervalId = setInterval(() => fetchNotifications(true), POLL_INTERVAL);
    };

    const stop = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        if (hiddenQueueRef.current.length > 0) {
          showToasts(hiddenQueueRef.current);
          hiddenQueueRef.current = [];
        }

        fetchNotifications(true);
        start();
      } else {
        stop();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    if (document.visibilityState === "visible") start();

    return () => {
      stop();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [session, fetchNotifications, showToasts]);

  // Llegar por cualquier camino a la página de un aviso lo da por visto. Solo al entrar: si el aviso llega
  // estando ya en esa página, se queda pendiente para que no se pierda.
  useEffect(() => {
    if (!loaded || !pathname) return;
    const ids = notificationIdsSeenAt(notificationsRef.current, pathname);
    if (ids.length === 0) return;
    syncSeen(ids);
    for (const id of ids) void fetch(`/api/notifications/${id}`, { method: "PATCH" }).catch(() => {});
  }, [loaded, pathname, syncSeen]);

  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await fetch("/api/notifications/read-all", { method: "PATCH" }).catch(() => {});
  }, []);

  const deleteNotification = useCallback(async (id: string) => {
    setNotifications((prev) => {
      const target = prev.find((n) => n.id === id);
      if (target && !target.isRead) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      return prev.filter((n) => n.id !== id);
    });
    await fetch(`/api/notifications/${id}`, { method: "DELETE" }).catch(() => {});
  }, []);

  // «Borrar» se puede deshacer: la lista se vacía ya, pero el borrado en el servidor espera 6 s (crítica 2026-12-18, F8).
  // Si se cierra la pestaña antes, no se borra nada: perder un borrado es mejor que perder notificaciones.
  const clearAll = useCallback(() => {
    const snapshot = notifications;
    const unread = unreadCount;
    if (snapshot.length === 0) return;
    setNotifications([]);
    setUnreadCount(0);
    const timer = setTimeout(() => {
      void Promise.all(snapshot.map((n) => fetch(`/api/notifications/${n.id}`, { method: "DELETE" }).catch(() => {})));
    }, 6000);
    sileo.action({
      title: snapshot.length === 1 ? "Notificación borrada" : `${snapshot.length} notificaciones borradas`,
      position: "top-center",
      duration: 6000,
      button: {
        title: "Deshacer",
        onClick: () => {
          clearTimeout(timer);
          setNotifications(snapshot);
          setUnreadCount(unread);
        },
      },
    });
  }, [notifications, unreadCount]);

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        markAsRead,
        syncSeen,
        markAllAsRead,
        deleteNotification,
        clearAll,
        refresh: () => fetchNotifications(false),
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be inside NotificationProvider");
  return ctx;
}
