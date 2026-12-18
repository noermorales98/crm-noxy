---
author: Noeli
branch: main
status: done
---

# Sidebar: pendientes tras la segunda crítica (sin tocar el selector)

## Intent
La dueña pidió avanzar con los pendientes del sidebar, con una condición: **el selector de modos se queda arriba** y debajo las opciones del modo (la zona fija ya se retiró).

## Scope
- **Recientes con pantallas:** además de las fichas, guarda cada destino del menú que abres, con su nombre del menú. Enseña como mucho 4 y nunca lo que ya está en la lista del modo abierto (`visibleRecents`). Así Contactos, el Asistente o Calendario quedan a un clic desde otro modo, sin zona fija.
- **Atajos de teclado:** ventana `ShortcutsDialog` (⌘K, ⌘B, ⌘J, ⌥1…5, ←/→, ?). Se abre con «?» fuera de un campo o desde «Atajos de teclado» en el menú de cuenta.
- **ESLint:** el modo guardado, el riel contraído y Recientes se leen de `localStorage` con `useSyncExternalStore` (sin `setState` en efectos). `NotificationContext` asigna su ref en un efecto. Sidebar y contexto quedan sin errores.

## Checklist
- [x] Recientes — tras visitar /contacts, /assistant y /contenido/general, en /pipeline (Ventas) sale «Calendario, Inicio, Docs, Asistente».
- [x] Atajos — «?» abre la ventana con 6 atajos, foco en «Cerrar», Esc la cierra; el menú de cuenta lista «Atajos de teclado ?».
- [x] Riel — ⌘B pasa a 64px y vuelve a 272px; `noxy.sidebar.collapsed` 1/0.
- [x] El selector sigue arriba de la lista en todas las pantallas probadas.
- [x] `npm test` 1463 pass, 0 fail; ESLint limpio en Sidebar, sidebar/, AccountMenu, NotificationContext, useSidebarSummary.
- [ ] Aviso «No se pudieron cargar los avisos» — sin forzar el fallo en vivo.
- [ ] «Deshacer» de notificaciones y «Volver a…» tras cambiar de marca — los prueba la dueña (tocan datos reales).

## Evidence
Servidor de desarrollo reiniciado con `.next` limpio: Turbopack deja módulos rotos («module factory is not available») tras muchos cambios seguidos; no es un fallo del código.

## Next
- 52 errores de TypeScript solo en tests (imports con `.ts`, tipos de fixtures). Opción: `allowImportingTsExtensions` en tsconfig y arreglar fixtures.
- Worktrees `ui-controles-encabezado`, `ui-sidebar-menu` y `agentes-avatar`: ya unidos a main; solo tienen copias ignoradas (.env, .next, node_modules). Se pueden retirar con el visto bueno de la dueña.
