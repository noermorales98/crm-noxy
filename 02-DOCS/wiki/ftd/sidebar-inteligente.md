---
author: Noeli
status: done
---

# Sidebar inteligente: píldora del modo, «Nuevo» con menú, avisos y «Hoy»

## Intent
La dueña eligió I1 (pestaña activa con nombre) + «Nuevo deal» de I4 + bloque «Hoy» de I3, más I5 (avisos en la lista) e I9 («Nuevo» con menú). Pidió que sea inteligente, que sugiera cosas, que no se sature y con animaciones.

## Scope
- **Pestañas de modo** (`Sidebar.tsx`): la activa se abre en una píldora con su nombre corto; las demás son iconos (32px en escritorio con ratón, 44px en táctil). Ancho 256px. El nombre entra con una transición de ancho y opacidad.
- **«Nuevo»** (`sidebar/SidebarNewButton.tsx`): crea lo de la pantalla abierta (Cotizaciones → cotización, Contactos → contacto…) y, si no tiene, lo del modo (Ventas → deal, Trabajo → tarea, Correo → correo, Contenido → pieza). La flecha abre hasta 4 opciones más. Abre el diálogo de la pantalla sin recargar (`useCreateIntent`: evento si ya estás ahí, `?nuevo=` si navega). Contraído: un botón «+».
- **Avisos** (`listHints`): chips junto a Pipeline (deals con seguimiento vencido), Cotizaciones (enviadas que vencen en 3 días), Tareas (vencidas), Citas (hoy) y Calendario de contenido (hoy sin publicar). **Como mucho 2**, urgentes primero, solo del modo abierto. Contraído: un punto de color.
- **«Hoy»** (`sidebar/SidebarToday.tsx`): fecha, tareas y citas del día, la próxima cita y **una sola sugerencia** (la del modo abierto sube). «Ahora no» la oculta hasta mañana y entra la siguiente. Sin nada: «Todo al día». Se oculta en pantallas de menos de 760px de alto y en Contenido (allí está el mini calendario).
- **Datos** (`/api/sidebar/summary`): solo de los módulos que puedes ver; «hoy» en la zona de la organización (Cancún). Se pide al cambiar de pantalla (máx. cada 30 s), al volver a la pestaña y cada 2 min.
- **Animaciones**: píldora (ancho/opacidad), etiqueta de «Nuevo» al cambiar, menú (`crm-menu-enter`), «Hoy» y cada sugerencia nueva (`crm-enter`), chips y puntos (`crm-pop`, nuevo). Todas se apagan con movimiento reducido.

## Checklist
- [x] 1280px: los 5 modos caben (píldora 88–105px + 4 × 36px), sin desbordar.
- [x] /forms: «Nuevo deal» → /pipeline con el diálogo abierto y sin `?nuevo=` en la URL.
- [x] Menú → Contacto → /contacts con su diálogo; el botón pasa a «Nuevo contacto»; en la misma pantalla lo vuelve a abrir.
- [x] Pipeline con «1 vencido»; Calendario con «3 hoy».
- [x] «Ahora no» cambia a la siguiente sugerencia (se dejó sin descartes al terminar).
- [x] Contraído: 64px con «+ Nueva pieza».
- [x] `npm test` en verde (5 pruebas nuevas en `sidebar-insights.test.ts`).

## Evidence
`GET /api/sidebar/summary` 200 en 0,7–1,3 s. No se creó ni guardó nada: los diálogos se abrieron y cerraron.

## Next
- Con un aviso, «Pipeline de ventas» se recorta («Pipeline de v…»).
- Ideas aún no hechas: fijados (I7), meta del mes (I8), estado de conexiones (I10).

## Ajuste (petición de la dueña)
- Pestañas de modo más compactas en escritorio: 32px de alto (antes 44px por el mínimo global), iconos de 16px y separación fija.
- «Nuevo» más bajo: 32px en escritorio, texto de 13px.
- Bloque «Hoy» con más aire: relleno de 14px, más separación entre fecha, cita y sugerencia, y hasta 3 líneas de texto.
- Evidencia (1280×900): pestañas 32×32 y píldora 83×32 sin desbordar; «Nuevo» de 32px; «Hoy» de 165px.

## Ajuste 2 (petición de la dueña)
- Pestañas de modo solo con icono (sin nombres; el nombre sale en la etiqueta al pasar el cursor) y con la forma de las filas de la lista: 5 columnas iguales, 36px de alto, esquina de control (10px), fondo `nav-active` sin borde al estar activa.
- Evidencia (1280×900): 5 pestañas de 43×36; fondo rgb(225,228,234) y esquina 10px, iguales a la fila activa.

## Ajuste 3 (petición de la dueña)
- Se quita el botón «Nuevo» (acciones rápidas) del sidebar: lo veía saturado. `SidebarNewButton.tsx` y `useCreateIntent` se quedan (los diálogos siguen abriéndose con `?nuevo=`).
- Siguiente: elegir un rediseño entre las propuestas A (riel + lista), B (una sola lista plegable) y C (panel flotante con selector), visibles en `/sidebar-lab` (página de prueba, sin commit).
