---
author: Noeli
branch: main
status: done
---

# Sidebar: P2 y P3 restantes de la segunda crítica de impeccable

## Intent
Tras los 6 P1 (`sidebar-p1-segunda-critica.md`), la dueña pidió «avanza con lo que falta»: los hallazgos P2/P3 de `.impeccable/critique/2026-12-18T01-19-09Z__src-components-sidebar-tsx.md`.

## Scope
- **F7:** el menú de cuenta muestra solo la marca actual con «Cambiar de marca»; la lista aparece al pulsarlo y el foco va a la marca actual.
- **F8:** «Borrar» notificaciones se puede deshacer: aviso con «Deshacer» 6 s; el borrado en el servidor espera ese tiempo.
- **F11:** dentro de «Buscar marca» y «Nombre de la marca», Inicio, Fin y Tab son del campo.
- **F12:** si el resumen falla sin datos previos, el sidebar dice «No se pudieron cargar los avisos. Reintentar».
- **F13:** «Social Hub» → «Redes sociales»; «Publicaciones y viralidad» → «Rendimiento»; «Configurar SMTP / IMAP» → «Configurar la cuenta de correo»; en /projects todo dice «entrega» (nombre aprobado el 2026-11-23).
- **F14:** la carpeta se llama «Bandeja de entrada» en el sidebar y en la página.
- **F15/F16:** elegir un modo solo cambia la lista (no navega); las flechas eligen al pasar y el foco se queda en la pestaña; ⌥1…⌥5 eligen modo.
- **F18:** grupos del sidebar como `h3`; el panel de notificaciones enfoca su título al abrirse.
- **F19:** fuera `SidebarNewButton`, `SidebarToday`, `suggestions`, `nextAppointment`, `createActionsFor` y sus tests.

## Checklist
- [x] F15/F16 — en /contacts, clic en Trabajo: URL sigue /contacts, foco en «Trabajo»; → pasa a Ventas sin navegar; ⌥5 muestra Contenido.
- [x] F7 — menú cerrado: «Noxy Digital · Cambiar de marca», Perfil, Equipo…; al abrir, 4 marcas + Nueva marca y foco en la actual (`aria-current`).
- [x] F18 — notificaciones abiertas: foco en `sidebar-notifications-title`; grupos «Agenda», «Recientes» como h3.
- [x] F13/F14 — /contenido/social activo «Redes sociales»; /projects «Entregas» y «Nueva entrega».
- [x] Tests — `npm test` 1443 pass, 0 fail (nuevo test de ⌥1…5). tsc sin errores nuevos; ESLint solo errores previos.
- [ ] F8 en vivo — no se pulsó «Borrar» para no tocar notificaciones reales; cubierto por código.
- [ ] F12 en vivo — no se forzó el fallo del resumen.

## Next
- F5 a medias: «Recientes» solo guarda fichas, no pantallas.
- Ayuda (H10 = 1): no hay lista de atajos (⌘K, ⌘B, ⌘J, ⌥1…5) visible.
