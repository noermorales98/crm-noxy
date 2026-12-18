---
author: Noeli
branch: main
status: done
---

# Sidebar: los 6 P1 de la segunda crítica de impeccable

## Intent
La segunda crítica (23/40, `.impeccable/critique/2026-12-18T01-19-09Z__src-components-sidebar-tsx.md`) encontró que los avisos callaban lo más urgente y que el reparto por modos obligaba a recordar dónde vive cada cosa. La dueña eligió: **avisos fiables primero**, glosario **marca = organización, cliente = cliente de contenido**, y alcance **los 6 P1**.

## Scope
- **F1 (avisos):** el resumen (`/api/sidebar/summary`) cuenta `content.overdue` con la misma regla que el saludo del Inicio (no subido, fecha anterior a hoy). Pastilla roja «8 atrasadas» en Calendario y punto rojo en Contenido. Además: las citas que ya empezaron dejan de contar en «hoy» (F9) y el punto de los destinos del riel se anuncia en el nombre del enlace (F10).
- **F2 (modos con texto):** solo la ficha activa dice su nombre; las demás siguen siendo iconos (respeta la decisión del 2026-12-16 de no poner texto bajo los iconos). Sale el h2 repetido.
- **F3 (Correo):** un modo con un solo destino no repite su nombre en una fila: con `/emails` abierto se ve directamente Redactar y las carpetas.
- **F4 + F5 (zona fija):** «Inicio, Tareas, Contactos, Asistente» van bajo el buscador en todos los modos (`PINNED_ITEMS`). Abrirlos no cambia el modo: se queda el de la pantalla anterior. ⌘J abre el Asistente; su historial sale arriba de la lista en `/assistant`. Trabajo queda en Entregas, Empresas, Marcas y Agenda. La hoja «Más» del móvil empieza con «Siempre a mano».
- **F6 (glosario):** `/clientes` (sub-cuentas) pasa a «Marcas» en la navegación, su página y el diálogo de alta; `/contenido/clientes` vuelve a «Clientes». Glosario en `PRODUCT.md`.
- **F20:** fuera los `title` nativos que duplicaban el tooltip en contraer y buscar.

## Checklist
- [x] Resumen con `content.overdue` y citas futuras — en vivo: `{"overdue":8,"todayPending":0}` y Contenido con aria «Contenido, 8 piezas de contenido atrasadas».
- [x] Riel anuncia el aviso del destino — `aria-label` del enlace incluye `hint.aria`; el punto es `aria-hidden`.
- [x] Ficha activa con nombre — en /pipeline la pestaña Ventas mide 85px y dice «Ventas»; las otras 36px.
- [x] Correo sin fila redundante — en /emails la lista empieza en Redactar, Bandeja de entrada… (0 filas «Correo»).
- [x] Zona fija — Inicio, Tareas, Contactos, Asistente en /pipeline; desde /emails, Contactos conserva el modo Correo; ⌘J lleva a /assistant/new con «Conversaciones» e historial.
- [x] Riel — 64px, 18 controles en un solo eje, sin desborde.
- [x] Móvil 375 — hoja «Más» con «Siempre a mano» primero; sin desborde.
- [x] Glosario — Marcas (`/clientes`), Clientes (`/contenido/clientes`), PRODUCT.md.
- [x] `npm test` — 1445 pass, 0 fail. tsc sin errores nuevos; ESLint solo los 2 errores previos de Sidebar.tsx.

## Evidence
Verificado en el navegador (1440×900 y 375×812, cuenta real) el 2026-12-17. Tests de contrato actualizados: `crm-navigation-modes.test.ts` (reparto, zona fija, ⌘J), `redesign-shell-contract.test.ts` (ficha activa con nombre), `sidebar-insights.test.ts` (atrasadas).

## Revertido (2026-12-17)
La zona fija (F4/F5) se retiró a petición de la dueña: prefiere el selector de modos arriba y debajo solo las opciones del modo. Inicio, Tareas y Contactos vuelven a Trabajo; el Asistente a Contenido con su historial bajo su fila. Se conserva ⌘J. Tras unir `agentes-avatar`, el servidor de desarrollo tenía módulos rotos (Turbopack «module factory is not available»): se reinició con `.next` limpio.

## Next
- P2 pendientes de la segunda crítica: F7 (cambio de marca en un clic), F8 (borrar notificaciones sin deshacer), F11 (teclas del menú dentro de campos), F12 (error de avisos invisible), F13 (Social Hub, SMTP/IMAP), F15/F16 (modo que navega y foco tras navegar), F18, F19 (código muerto).
