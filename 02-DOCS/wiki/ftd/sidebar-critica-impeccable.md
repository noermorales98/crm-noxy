---
author: Noeli
branch: main
status: done
---

# Sidebar: crítica de impeccable y rediseño manteniendo los modos

## Intent
La crítica de impeccable (dos evaluaciones aisladas) dio 22/40 y 18 hallazgos: los modos escondían lo urgente y obligaban a recordar dónde vive cada cosa. La dueña eligió **mantener los modos y mejorarlos**, con alcance **todo** y sin zonas intocables. Informe: `.impeccable/critique/2026-12-18T00-49-49Z__src-components-sidebar-tsx.md`.

## Scope
- **F1:** cada pestaña de modo no abierto lleva un punto con su aviso más urgente (`modeAlert` en `sidebar-insights.ts`), y el `aria-label` lo dice («Trabajo, 1 cita hoy»). En Correo cuenta los no leídos.
- **F2:** las flechas del selector solo mueven el foco; Intro o Espacio eligen el modo.
- **F3:** Esc cierra el menú de cuenta aunque se haya abierto con clic.
- **F4:** el nombre del modo va encima de su lista. Ventas tiene icono propio (`ChartIncreaseIcon`), distinto del de Pipeline.
- **F5:** se quita la lupa de la cabecera con la barra abierta (queda el buscador ⌘K).
- **F6:** Correo tiene una sola pastilla activa; el filtro de cuenta usa palomita y `aria-pressed`.
- **F7:** contraer siempre arriba a la izquierda; marca y cuenta siempre abajo (en el riel, isotipo compacto con la foto).
- **F8:** «Clientes» de Contenido pasa a «Marcas».
- **F9:** «Modelos de IA» sale del menú de cuenta (está en Ajustes). Tras cambiar de marca, un aviso ofrece «Volver a …».
- **F10:** en el riel, los modos van en la misma franja gris (vertical), separados de los destinos por una línea.
- **F11:** las carpetas de Correo son enlaces reales (`/emails?box=…`).
- **F12:** el riel usa 36px en todos sus controles en escritorio.
- **F13:** vuelve «Recientes» (las últimas 4 fichas). Usa el título de cabecera o, si no hay, el `h1` de la ficha.
- **F14:** al elegir un modo, su primera pantalla se marca activa al instante.
- **F15:** «Citas agendadas», «Tipos de cita».
- **F16:** el «tick» suena al hacer clic en un enlace, no al pasar el cursor.
- **F17:** DESIGN.md («Marco claro») y los comentarios describen el sidebar actual.
- **F18:** la lista es `role="tabpanel"` y la pestaña activa la apunta con `aria-controls`.

## Checklist
- [x] F1: en /pipeline, Trabajo lleva punto informativo y `aria-label` «Trabajo, 1 cita hoy» — medido. Test `modeAlert`.
- [x] F2: tras ArrowRight, foco en Ventas y la ruta sigue en «/» — medido.
- [x] F3: menú abierto con clic; tras Escape, `aria-expanded=false` — medido.
- [x] F4/F14: título «Ventas» sobre la lista; a 250ms del clic ya está activo «Pipeline de ventas» — medido.
- [x] F5: la cabecera solo tiene «Contraer» y «Notificaciones» — medido.
- [x] F6/F11: en /emails, una sola pastilla («Bandeja de entrada»); las carpetas apuntan a `/emails?box=…`; «Todas» con `aria-pressed=true`; Enviados se activa al instante — medido.
- [x] F7/F10/F12: en el riel, 14 controles de 36px en x=31,5; contraer arriba (y=10), marca abajo (y=856) — medido.
- [x] F9: el menú ya no tiene «Modelos de IA» — medido. El aviso «Volver» no se probó en vivo (exigiría cambiar de marca real).
- [x] F13: abrir un contacto guarda «Antonia Téllez» y aparece en Recientes — medido.
- [x] Móvil 375: sin desborde — medido.
- [x] `npm test`: 1443 pasan. Contratos actualizados: franja de modos (avisos y tabpanel) y menú de cuenta sin Modelos de IA.

## Evidence
Navegador 1440×900 con la cuenta real. No se cambió de marca ni se cerró sesión. Lint: solo quedan los 2 avisos que ya existían en `Sidebar.tsx`.

## Next
- Probar el aviso «Volver a …» cambiando de marca a propósito.
- Separar las marcas en su propio disparador, si el aviso no basta (la crítica lo planteaba).
- Volver a correr `/impeccable critique` para ver la nueva puntuación.
