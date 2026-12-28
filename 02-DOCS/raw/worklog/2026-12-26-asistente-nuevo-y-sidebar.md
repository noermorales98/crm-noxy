# Asistente: barra, búsqueda, nombres y modo oscuro

- Qué: arreglado «Nuevo», barra simplificada con vuelta al menú, acceso fijo, un solo buscador, nombres de chat cortos y distintos, y lo elegido visible en modo oscuro en todo el CRM.
- Por qué: los chats quedaban al fondo, no había forma clara de volver y en oscuro lo activo parecía desactivado.
- Dónde: `src/components/Sidebar.tsx`, `src/components/context-navs.tsx`, `src/lib/chat-title.ts`, `src/lib/search-service.ts`, `src/lib/crm-themes.ts`, `src/lib/appearance-css.ts`.
- Resultado: tests en verde. Detalle y pruebas en `02-DOCS/wiki/ftd/asistente-nuevo-y-sidebar.md`.
- Después: «Buscar» y «Asistente» unidos en «Buscar o preguntar», y la carita como icono del asistente.
- Hecho: `prisma/sql/contact-company-name.up.sql` aplicada en producción (221 contactos, sin cambios).
