# 2026-12-20 · Crítica de Inicio, P1–P3

- Hecho: F1–F22, F5, F13, F15, F18, F19, F24, F26, F30, F31 y F33 de la crítica (23/40). Detalle y evidencia en `02-DOCS/wiki/ftd/inicio-critique-p1.md`.
- Producción: aplicado `prisma/add_dashboard_views.sql` (tabla `DashboardView`, columna `activeViewId`, 2 claves foráneas), con permiso explícito de la dueña. Retroceso: `prisma/rollback_dashboard_views.sql`. Subido `main` (`220acd5..dead190`).
- Decisiones: «Hoy» agrupa por clienta; «Mi día» sustituye lo repetido; barra de edición pegajosa y no fija; fallo de lectura por widget en vez de un 0.
- Pendiente de la dueña: F23, F28 y F29 (global, ver la ficha), F10 copia de vista.
