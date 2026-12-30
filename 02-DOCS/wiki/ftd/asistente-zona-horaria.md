---
author: Noeli
branch: main
status: done
---
# Asistente: horas y «hoy» en la zona de la organización

## Intent
El chat dijo «jueves 1:00 a. m.» de una cita del miércoles 30-dic a las 8:00 p. m. (Cancún). El contexto de la IA daba formato a las fechas sin zona y el servidor corre en UTC.

## Scope
- Dentro: todo el texto con fechas que recibe la IA (`ai-context.ts`, `ai-context-modules.ts`, `assistant-context.ts`), límites de hoy, semana y mes, título e invitado de las citas próximas, fecha del título de las programaciones.
- Fuera: datos guardados (están bien), respuestas ya escritas en chats anteriores, herramientas MCP (devuelven ISO con su zona).

## Reglas
- Cita u otro instante: siempre en la zona de la organización. Una cita a las 7 p. m. de Cancún es medianoche UTC exacta: no se puede tratar como «solo fecha».
- Vencimiento o seguimiento con solo fecha (medianoche UTC): día de calendario, no se convierte (`task-due.ts`).
- Piezas de contenido, cobros e inicio de cliente: siempre día UTC.

## Checklist
- [x] Reglas puras con pruebas, también con el proceso en UTC — `ai-dates.test.ts`.
- [x] Contexto con la cita real en su día y hora, y con título — prueba contra la base local con `TZ=UTC`.
- [x] «Hoy» y «vencidas» con la zona de la organización.
- [x] Suite, tipos, lint, compilación y revisor.

## Evidence
- `ai-dates.test.ts` 8/8, con el proceso en UTC: 8 p. m., 7 p. m. (medianoche UTC), solo fecha, límites de hoy, semana y mes.
- Contexto real contra la base local con `TZ=UTC`: dos citas de prueba (borradas) salieron «mié, 30 de dic de 2026, 07:00 p.m.» y «08:00 p.m.», con título e invitado; seguimiento guardado `2026-12-24T00:00Z` → «24 de dic».
- Suite completa sin fallos, `tsc` sin errores fuera de las pruebas, `eslint` limpio en `src/lib`, `next build` termina bien.
- Revisor (nivel 1): un hallazgo, corregido: los datos de la pantalla abierta (`wonAt` del deal) iban en UTC → `localizedJson`.
- No ejecutado: una respuesta real del modelo en el chat; producción.

## Next
Push (despliega en Vercel) cuando Noeli lo pida. Sin cambios de base de datos. Preguntar en un chat nuevo: el anterior conserva la respuesta equivocada.
