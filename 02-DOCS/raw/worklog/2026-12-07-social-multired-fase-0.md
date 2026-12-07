# 2026-12-07 · Social Hub fase 0 multi-red

- Hecho: lista única de redes (solo Facebook e Instagram encendidas), guarda de red en el publicador, filtros de red en revisión de acceso y medición, pantallas sin asumir Meta, auditoría diaria `NETWORK_UNAVAILABLE`. Sin migraciones.
- Integrado con el rediseño del panel de videos (merge de main, conflicto solo en pruebas). Tests 1420 OK, build OK.
- Subido a main (e5858f3).
- Decisiones: la guarda va en un único punto (`withNetworkGuard`); los nombres de red se comparan exactos y falla cerrado.
- Pendiente de la dueña: revisión visual de Social Hub; reconectar Facebook y «actualizar ahora» para confirmar que el error #10 desaparece.
- Cola de decisiones: ver `02-DOCS/wiki/sdd/progress/social-multired-fase-0.md` (Q1–Q3).
