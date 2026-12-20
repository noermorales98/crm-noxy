import { google } from "googleapis";
import { prisma } from "@/src/lib/db";
import { googleEventsCache } from "@/src/lib/google-events-cache";
import { buildContentEventBody, type ContentEventInput } from "@/src/lib/content-google-event";

export function getGoogleOAuthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
}

export function getGoogleAuthUrl() {
  const oauth2Client = getGoogleOAuthClient();
  return oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: ["https://www.googleapis.com/auth/calendar"],
    prompt: "consent",
  });
}

export async function getCalendarClient(organizationId: string) {
  const token = await prisma.googleCalendarToken.findUnique({
    where: { organizationId },
  });
  if (!token) return null;

  const oauth2Client = getGoogleOAuthClient();
  oauth2Client.setCredentials({
    access_token: token.accessToken,
    refresh_token: token.refreshToken ?? undefined,
    expiry_date: token.expiresAt?.getTime(),
  });

  // Persist refreshed tokens automatically
  oauth2Client.on("tokens", async (tokens) => {
    await prisma.googleCalendarToken.update({
      where: { organizationId },
      data: {
        accessToken: tokens.access_token ?? token.accessToken,
        expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      },
    });
  });

  const calendar = google.calendar({ version: "v3", auth: oauth2Client });
  return { calendar, calendarId: token.calendarId };
}

export interface AppointmentForSync {
  id: string;
  startTime: Date;
  endTime: Date;
  guestName: string;
  guestEmail: string;
  notes?: string | null;
  googleEventId?: string | null;
  appointmentType: { name: string; location?: string | null };
}

export async function syncAppointmentToCalendar(
  organizationId: string,
  appointment: AppointmentForSync
): Promise<string | null> {
  const client = await getCalendarClient(organizationId);
  if (!client) return null;

  const { calendar, calendarId } = client;

  const eventBody = {
    // Una cita sin tipo usa su título como nombre de la persona: no se repite.
    summary: appointment.guestName && appointment.guestName !== appointment.appointmentType.name ? `${appointment.appointmentType.name} — ${appointment.guestName}` : appointment.appointmentType.name,
    description: appointment.notes ?? "",
    location: appointment.appointmentType.location ?? undefined,
    start: { dateTime: appointment.startTime.toISOString() },
    end: { dateTime: appointment.endTime.toISOString() },
    // Una cita creada a mano puede no tener correo: sin invitado en el evento.
    attendees: appointment.guestEmail ? [{ email: appointment.guestEmail, displayName: appointment.guestName }] : [],
    reminders: {
      useDefault: false,
      overrides: [
        { method: "email" as const, minutes: 24 * 60 },
        { method: "popup" as const, minutes: 60 },
      ],
    },
  };

  try {
    if (appointment.googleEventId) {
      const res = await calendar.events.update({
        calendarId,
        eventId: appointment.googleEventId,
        requestBody: eventBody,
      });
      googleEventsCache.invalidate(organizationId);
      return res.data.id ?? null;
    } else {
      const res = await calendar.events.insert({
        calendarId,
        requestBody: eventBody,
      });
      googleEventsCache.invalidate(organizationId);
      return res.data.id ?? null;
    }
  } catch (err) {
    console.error("[google-calendar] Failed to sync event:", err);
    return null;
  }
}

/** Borra el evento. Devuelve `true` si ya no existe (borrado, inexistente o sin Google conectado) y `false` si falló. */
export async function deleteGoogleCalendarEvent(
  organizationId: string,
  eventId: string
): Promise<boolean> {
  const client = await getCalendarClient(organizationId);
  if (!client) return true;

  const { calendar, calendarId } = client;
  try {
    await calendar.events.delete({ calendarId, eventId });
    googleEventsCache.invalidate(organizationId);
    return true;
  } catch (err) {
    if (isMissingGoogleEvent(err)) return true;
    console.error("[google-calendar] Failed to delete event:", err);
    return false;
  }
}

function isMissingGoogleEvent(err: unknown): boolean {
  const code = (err as { code?: number; response?: { status?: number } })?.code
    ?? (err as { response?: { status?: number } })?.response?.status;
  return code === 404 || code === 410;
}

export async function syncContentItemToCalendar(
  organizationId: string,
  item: ContentEventInput & { googleEventId?: string | null }
): Promise<string | null> {
  const client = await getCalendarClient(organizationId);
  if (!client) return null;

  const { calendar, calendarId } = client;
  const requestBody = buildContentEventBody(item);

  const insert = async () => {
    const res = await calendar.events.insert({ calendarId, requestBody });
    googleEventsCache.invalidate(organizationId);
    return res.data.id ?? null;
  };

  try {
    if (item.googleEventId) {
      try {
        const res = await calendar.events.update({
          calendarId,
          eventId: item.googleEventId,
          requestBody,
        });
        googleEventsCache.invalidate(organizationId);
        return res.data.id ?? item.googleEventId;
      } catch (err) {
        if (!isMissingGoogleEvent(err)) throw err;
        return await insert();
      }
    }
    return await insert();
  } catch (err) {
    console.error("[google-calendar] Failed to sync content item:", err);
    return null;
  }
}

export interface CalendarEventSummary {
  id: string;
  summary: string;
  start: Date;
  end: Date;
  location?: string | null;
  htmlLink?: string | null;
  description?: string | null;
  /** Evento de todo el día: Google lo manda como fecha sin hora, así que `start`/`end` son medianoche del servidor, no un instante real. */
  allDay?: boolean;
}

function parseEventDate(
  start?: { dateTime?: string | null; date?: string | null },
  end?: { dateTime?: string | null; date?: string | null }
): { start: Date; end: Date; allDay?: boolean } | null {
  if (start?.dateTime) {
    const startDate = new Date(start.dateTime);
    const endDate = end?.dateTime ? new Date(end.dateTime) : startDate;
    return { start: startDate, end: endDate };
  }
  if (start?.date) {
    const startDate = new Date(`${start.date}T00:00:00`);
    const endDate = end?.date ? new Date(`${end.date}T00:00:00`) : startDate;
    return { start: startDate, end: endDate, allDay: true };
  }
  return null;
}

export async function listGoogleCalendarEvents(
  organizationId: string,
  timeMin: Date,
  timeMax: Date,
  /** `strict`: un fallo de Google se lanza en vez de devolver `[]` (la caché de Inicio no debe guardarlo como «sin eventos»). */
  options?: { strict?: boolean }
): Promise<CalendarEventSummary[]> {
  const client = await getCalendarClient(organizationId);
  if (!client) return [];

  const { calendar, calendarId } = client;
  try {
    const res = await calendar.events.list({
      calendarId,
      timeMin: timeMin.toISOString(),
      timeMax: timeMax.toISOString(),
      singleEvents: true,
      orderBy: "startTime",
      maxResults: 100,
    });

    const items = res.data.items ?? [];
    const events: CalendarEventSummary[] = [];

    for (const item of items) {
      if (!item.id) continue;
      const dates = parseEventDate(item.start, item.end);
      if (!dates) continue;
      events.push({
        id: item.id,
        summary: item.summary ?? "(Sin título)",
        start: dates.start,
        end: dates.end,
        location: item.location ?? null,
        htmlLink: item.htmlLink ?? null,
        description: item.description ?? null,
        ...(dates.allDay ? { allDay: true } : {}),
      });
    }

    return events;
  } catch (err) {
    console.error("[google-calendar] Failed to list events:", err);
    if (options?.strict) throw err;
    return [];
  }
}
