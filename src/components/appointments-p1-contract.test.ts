import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Contratos de la crítica de /appointments (F1, F2, F4, F6, F9, F19): leen el fuente sin comentarios.
const code = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const page = code("../../app/appointments/page.tsx");
const patch = code("../../app/api/appointments/[id]/route.ts");
const list = code("../../app/api/appointments/route.ts");
const confirm = code("../context/ConfirmContext.tsx");

test("F1/F2: Citas abre en «Próximas» y el subtítulo nombra la siguiente cita aunque no sea la pestaña activa", () => {
  assert.match(page, /useState<AppointmentTab>\("upcoming"\)/);
  assert.match(page, /todaySummary\(appointments, browserTimezone\(\), now\)/);
  assert.match(page, /siguiente /);
});

test("F4: «Falta registrar resultado» es un aviso con «Se hizo» y «No asistió» a la vista", () => {
  assert.match(page, /<Chip tone="warn">Falta registrar resultado<\/Chip>/);
  assert.match(page, /statusActionsFor\(appt, now\)[\s\S]{0,120}action\.key === "complete" \|\| action\.key === "no_show"/);
  assert.match(patch, /STATUSES = \["CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"\]/);
});

test("reagendar a futuro una cita con resultado la confirma de nuevo, en la web y en el MCP, salvo que se envíe un estado", () => {
  assert.match(patch, /body\.status === undefined \? statusAfterReschedule\(existing, built\.value\) : null/);
  assert.match(code("../lib/mcp/crud-tools.ts"), /rest\.status === undefined \? statusAfterReschedule\(cur, \{ startTime: start, endTime: end \}\) : null/);
});

test("F6: búsqueda por persona, título o correo y ventana de 90 días con carga aparte", () => {
  assert.match(page, /label="Buscar citas"/);
  assert.match(page, /searchAppointments\(filterAppointments/);
  assert.match(page, /WINDOW_DAYS = 90/);
  assert.match(page, /\?from=\$\{encodeURIComponent/);
  assert.match(list, /\{ gte: from \}/);
});

test("F9: cancelar borra el evento de Google, avisa solo si se marca la casilla y dice qué pasa", () => {
  // se espera el borrado y solo entonces se olvida el id: un fallo no deja un evento huérfano sin reintento
  assert.match(patch, /googleRemoved = await deleteGoogleCalendarEvent\(organizationId, existing\.googleEventId\)/);
  assert.match(patch, /if \(googleRemoved\) await prisma\.appointment\.update\(\{ where: \{ id \}, data: \{ googleEventId: null \} \}\)/);
  assert.match(patch, /replyTo: session\.user\.email/);
  assert.match(code("../lib/google-calendar.ts"), /deleteGoogleCalendarEvent\([\s\S]{0,120}Promise<boolean>/);
  assert.match(patch, /body\.notifyGuest === true && hasEmail\(updated\.guestEmail\)/);
  assert.match(patch, /\(editing \|\| reopening\) && updated\.status !== "CANCELLED"/, "reactivar vuelve a crear el evento");
  const hook = code("../components/appointments/useAppointmentStatus.ts");
  assert.match(hook, /checkbox: canNotify \? \{ label: `Avisar a \$\{appt\.guestName\} por correo` \}/);
  assert.match(hook, /Google Calendar/);
  assert.match(page, /useAppointmentStatus\(refreshAfterChange\)/);
  assert.match(confirm, /confirmDetailed/);
  assert.doesNotMatch(confirm, /defaultChecked \?\? true/, "la casilla de aviso nunca llega marcada");
});

test("F9: eliminar una cita también quita su evento de Google", () => {
  assert.match(patch, /appointment\.googleEventId[\s\S]{0,200}await deleteGoogleCalendarEvent/);
});

test("F19/F20: cerrar, volver y llamar/escribir miden 44 px en móvil", () => {
  assert.match(code("../components/ManualAppointmentDialog.tsx"), /<Dialog\b/, "usa la ventana común");
  assert.match(code("../components/ui/Dialog.tsx"), /aria-label="Cerrar"\s+className="flex size-11 /);
  assert.match(code("../components/appointments/AppointmentHeader.tsx"), /aria-label="Volver a Citas agendadas"[\s\S]{0,80}className="flex size-11 [^"]*lg:size-10/);
  assert.match(page, /href=\{`tel:\$\{appt\.guestPhone\}`\} className="inline-flex min-h-11 [^"]*lg:min-h-0"/);
  assert.match(page, /href=\{`mailto:\$\{appt\.guestEmail\}`\} className="inline-flex min-h-11 [^"]*lg:min-h-0"/);
});

test("«No asistió» se nombra igual en el detalle de la cita, del cliente, del contacto y del deal", () => {
  for (const file of ["../components/appointments/AppointmentInfoCard.tsx", "../components/detail/ClientDetail.tsx", "../components/detail/ContactDetail.tsx", "../components/DealDetailClient.tsx"]) {
    assert.match(code(file), /No asistió/, file);
  }
});

test("una respuesta vieja de la lista no pisa a la más reciente", () => {
  assert.match(page, /const request = \+\+latestRequest\.current/);
  assert.match(page, /if \(request !== latestRequest\.current\) return/);
});

test("F8: el detalle de la cita deja editar, cambiar el estado y eliminar sin volver a la lista", () => {
  const detail = code("../../app/appointments/[id]/page.tsx");
  assert.match(detail, /appointmentActions=\{menuActions\}/);
  assert.match(detail, /title: "Editar o reprogramar"/);
  assert.match(detail, /statusActions\.map\(\(action\) => \(\{ key: action\.key/);
  assert.match(detail, /remove\(appointment\)\.then\(\(gone\) => gone && router\.push\("\/appointments"\)\)/);
  assert.match(detail, /<ManualAppointmentDialog open=\{editing\} appointment=\{appointment\}/);
  assert.match(detail, /needsResult=\{pending\}/);
  const card = code("../components/appointments/AppointmentInfoCard.tsx");
  assert.match(card, /Esta cita ya pasó\. ¿Cómo terminó\?/);
  assert.match(card, /needsResult \? <Chip tone="warn">Falta registrar resultado<\/Chip>/);
  assert.match(card, /Editar o reprogramar/);
  const navbar = code("../components/appointments/AppointmentHeader.tsx");
  assert.match(navbar, /<GroupLabel>Cita<\/GroupLabel>/);
  assert.match(navbar, /danger \? "text-danger" : "text-text-primary"/);
});

test("F15: la descripción se nombra en el detalle (columna de datos · Descripción), igual que el campo del diálogo", () => {
  assert.match(code("../components/appointments/AppointmentInfoCard.tsx"), />Descripción<\/h2>/);
  assert.match(code("../components/ManualAppointmentDialog.tsx"), /Descripción \(opcional\)/);
  assert.match(page, /label: "Abrir la cita"/);
});

test("F8: el foco no se pierde: vuelve al botón del menú y, tras registrar el resultado, a los datos de la cita", () => {
  const navbar = code("../components/appointments/AppointmentHeader.tsx");
  assert.match(navbar, /document\.getElementById\(triggerId\)\?\.focus\(\);\s*setOpen\(false\);/);
  assert.match(navbar, /\{children\(closeAndRefocus\)\}/);
  const detail = code("../../app/appointments/[id]/page.tsx");
  assert.match(detail, /document\.getElementById\("appointment-info"\)\?\.focus\(\);\s*runStatus\(action\)/);
  assert.match(code("../components/appointments/AppointmentInfoCard.tsx"), /id="appointment-info" tabIndex=\{-1\}/);
  assert.match(detail, /current === "ready" && loadedId\.current === id \? current : "loading"/, "otra cita pasa por el esqueleto");
});

test("editar una cita desde la lista no le quita el tipo", () => {
  assert.match(list.slice(0, list.indexOf("export async function POST")), /appointmentType: \{ select: \{ id: true,/, "la lista trae el id del tipo");
  assert.match(code("../components/ManualAppointmentDialog.tsx"), /form\.typeId !== initial\.typeId \? \{ appointmentTypeId/, "el tipo solo viaja si cambió");
});
