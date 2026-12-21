---
author: Noeli
branch: main
status: done
---
# Detalle de cita: arreglos de la crítica de tres columnas (25/40)

## Intent
La dueña dijo que el detalle de cita «no está como las imágenes». La crítica de impeccable del 2026-12-21 (`.impeccable/critique/2026-12-21T02-53-55Z__app-appointments-id-page-tsx.md`) encontró 19 diferencias con la referencia `.impeccable/mocks/decision/3-columnas-referencia.png`. Se aplican las 19.

## Scope
- Lo que decidió la dueña:
  - La regla de 44 px se corrige **solo en esta página**.
  - Los colores siguen **el tema**, sin índigo fijo; los enlaces llevan subrayado para que se vean.
  - Se aplica lo que propone impeccable.
  - Entran los 19 hallazgos.
- Fuera de alcance:
  - La regla global de 44 px en el resto del CRM.
  - Deshacer «Agregar las N tareas»: esas tareas ya existen en el CRM y se abren desde «ya decididas».

## Checklist
- [x] F1 · botones con su alto de diseño en escritorio, solo en `[data-appt-detail]` (`revert-layer`).
- [x] F2 · enlaces de datos y fuente subrayados (tinta del tema).
- [x] F3 · fondo `surface-app` detrás de las tarjetas.
- [x] F4 · filas de pasos compactas: el detalle se abre al pulsar el título; la fecha dice «31 dic».
- [x] F5 · variante `outline` en `buttonClass` para «Agregar», «Entendido» y «Más»; en oscuro, borde más claro.
- [x] F6 · chips cortos («Cap. 6–10») y títulos con mayúscula inicial (`chipLabel`, `sentenceCase`, con prueba).
- [x] F7 · la nota se lee a 14 px con interlineado 1.55 en la cita.
- [x] F8 · filete de lado a lado; «Granola» es el enlace a la sesión; sin pie «N secciones».
- [x] F9 · «Siguientes pasos» ocupa todo el alto; en esta ruta el asistente se abre desde «Preguntar a la IA», sin burbuja.
- [x] F10 · pie de una línea; la fuente pasa al `title` del título.
- [x] F11 · «Cambiar resultado» en la tarjeta de datos (el otro resultado o reabrir).
- [x] F12 · fecha «jue 17 dic 2026».
- [x] F13 · cabecera de 56 px con título a 18 px.
- [x] F14 · móvil: la IA es un icono en la fila del título; los datos se resumen con «Ver todos los datos»; los pasos entran en la primera pantalla.
- [x] F15 · `buttonClass` con las variantes `outline`, `ghost` y `link` y el tamaño `xs`; se migran las recetas sueltas de pasos, nota y página. `ACTION` (fila de acción) se queda.
- [x] F16 · «Volver a sugerir» con texto.
- [x] F17 · «Deshacer» en el aviso de descarte y «Recuperar» en las ya decididas (API `restore`: solo DISMISSED → PENDING).
- [x] F18 · el chip activo se marca con la tinta del tema al 10 %.
- [x] F19 · título de la nota en h2 y secciones en h3.

## Evidence
- **Navegador :3000, 1440 claro:**
  - Alturas medidas: «Preguntar a la IA» y «Más» 40 px; acciones de datos 36 px; chips 28 px; filas de sección 40 px; «Agregar», «Descartar» y «Volver a sugerir» 32 px.
  - No aparece la burbuja; no hay desplazamiento lateral.
  - Caben los 5 pasos y las 7 secciones.
- **1440 oscuro:** 0 textos bajo AA.
- **375 móvil:**
  - 0 objetivos menores de 44 px y sin desplazamiento lateral.
  - Orden: datos (161), pasos (510), nota (1310).
  - Menús dentro de la pantalla; tras el ajuste, con 16 px de margen.
- **Controles:** npm test 2130 pasan / 0 fallan · tsc limpio · eslint 581 (línea base) · rsc risk nivel 1, con 1 revisor.

- **Revisor de nivel 1:** aprobado, sin bloqueos. Apliqué sus 2 should-fix:
  - `sentenceCase` conserva los nombres que siguen a «con», «de»… (con prueba).
  - «Deshacer» avisa si hay otra acción en curso.
- **Nits aplicados:** JSDoc en su sitio, `aria-controls` en «Cambiar resultado» y `aria-label` «Abrir en Granola».
- **Nits que quedan:**
  - `pb-24` en móvil reserva el sitio de una burbuja que esta página ya no muestra en escritorio (en móvil la burbuja no existe).
  - El foco se pierde cuando la burbuja vuelve a montarse al abrir el panel.
  - Si una nota no tiene título, sus secciones (h3) quedan sin h2.
- **Después de los arreglos:** npm test 2130 pasan / 0 fallan · tsc limpio · eslint 581.

## Next
Commit local hecho. Falta que la dueña lo vea en :3000 y apruebe el push.

## Ronda 2 · crítica 27/40 (P1 y P2)
La dueña pidió «Sí, P1 y P2». La crítica está en `.impeccable/critique/2026-12-21T03-14-22Z__app-appointments-id-page-tsx.md`.

- [x] F1 · subrayado de enlaces al 55 % del color del enlace (≥3:1), en la tarjeta de datos y en la fuente de la nota.
- [x] F2 · «Abrir todas» pasa a un icono al final de los chips (ya no ocupa una fila propia).
- [x] F3 · el índice de chips se queda fijo arriba de la columna al desplazar la nota; barra de scroll fina.
- [x] F4 · chip largo cortado antes de « y », « de » o «:» («Pendientes»); los capítulos no se cortan.
- [x] F5 · «N puntos» cuenta solo las viñetas de primer nivel (con prueba).
- [x] F6 · «Deshacer» en el aviso de «Agregar las N tareas» y de «Agregar» de una tarea: acción `unaccept`, que borra la tarea y devuelve el paso a PENDING, en una transacción. Solo tareas.
- [x] F7 · menús con foco al abrir, flechas, Inicio y Fin; Escape devuelve el foco al botón; Tab cierra.
- [x] F12 · en móvil el título va en su propia fila y «Preguntar a la IA» conserva su texto.

**Evidencia (navegador :3000):**
- **1440:**
  - Chips en 2 filas con el icono.
  - Puntos 4 · 4 · 5 · 7 · 4 · 8 (antes 26 y 32).
  - Con todo abierto y desplazado 1800 px, el índice queda en top 0.
  - Menú «Más»: el foco entra en «Editar o reprogramar», ↓ lleva a «Reabrir cita», Fin a «Copiar enlace», y Escape devuelve el foco a «Más acciones».
- **375:** cabecera de 88 px con el título en 1 línea; 0 objetivos menores de 44 px; sin desplazamiento lateral.
- **Controles:** npm test 2132/0 · tsc limpio · eslint 581 · rsc risk nivel 1.
- **Sin probar en el navegador:** el «Deshacer» de tareas, porque crea y borra tareas reales. Lo cubren el contrato y el revisor.
- **Revisor de nivel 1:** sin bloqueos. Apliqué sus 2 should-fix:
  - «Deshacer» no borra una tarea completada o editada: responde 409 y explica qué hacer.
  - Tab dentro de un menú devuelve el foco al botón antes de cerrar.
- **Nit aplicado:** los chips ya no se cortan antes de « de », para no generar chips iguales (con prueba).
- **Nits que quedan:**
  - `scroll-mt-28` es fijo. Basta para 2 filas de chips (91 px medidos); con 3 filas taparía un poco.
  - Un deshacer en bloque que falla a mitad avisa del error, pero el recuento solo nombra las tareas que sí se quitaron.
- **Después de los arreglos:** npm test 2132/0 · tsc limpio · eslint 581.

## Ronda 3 · crítica 29/40 (los tres P2)
La dueña pidió «Sí, los tres P2». La crítica está en `.impeccable/critique/2026-12-21T03-25-22Z__app-appointments-id-page-tsx.md`.

- [x] F1 · una sola barra en móvil (<1024 px). La barra superior muestra «volver» y el título de la cita en hasta 2 líneas, en lugar del menú, el logo y «Citas agendadas». Debajo queda solo la fila de acciones. Lo hace un estado nuevo, `detailHeader`, en `MobileChromeContext`, que se limpia al salir.
- [x] F2 · «Quitar» en las tareas agregadas de «ya decididas»: usa `unaccept`, que borra la tarea solo si nadie la tocó.
- [x] B1 · subrayado de «Granola» al 75 %.

**Evidencia (navegador :3000):**
- **375:**
  - La barra dice «‹ Sesión de revisión con Azucena», con el título en 2 líneas.
  - El cromo termina en 121 px (antes unos 160).
  - 0 objetivos por debajo de 44 px y sin desplazamiento lateral.
  - «Volver» lleva a /appointments y la barra recupera «Citas agendadas».
- **1440:** sin cambios. Volver y h1 visibles. Subrayado de «Granola» 3,73:1 (antes 2,46:1).
- **Sin ver en el navegador:** «Quitar». Esta cita no tiene tareas agregadas (solo una cita de seguimiento), así que lo cubre el contrato.
- **Controles:** npm test 2133 pasan / 0 fallan · tsc limpio · eslint 581 · rsc risk nivel 1.
- **Revisor de nivel 1:** aprobado. Apliqué su should-fix: la barra móvil la pone la página, no la cabecera. Así también hay «volver» mientras carga, si falla o si la cita no existe. Lo comprobé: /appointments/no-existe-123 muestra «‹ Cita».
- **Nit aplicado:** «Quitar» exige `resultId`.
- **Nits que quedan:**
  - En un detalle, la barra móvil no tiene el botón del menú; se llega desde «Más» en la barra inferior.
  - Tras «Quitar», el foco no vuelve al resumen.
- **Después de los arreglos:** npm test 2133/0 · tsc limpio · eslint 581.

## Ronda 4: P3 de la crítica 30/40

Lista de comprobación. Entre paréntesis, la prueba observada.

- [x] **F1.** El botón pulsado dice «Agregando…» o «Descartando…», con `aria-busy` (contrato).
- [x] **F2.** Sin chevron en los pasos. El título se subraya al pasar el ratón y su `title` dice «Ver el detalle de la IA» (navegador: 0 iconos en las filas).
- [x] **F3.** «Abrir todas» / «Cerrar todas» con texto. Subrayado, 28 px en escritorio (navegador).
- [x] **F4.** Los botones-enlace se subrayan solo en `[data-appt-detail]`, con la clase `crm-btn-link` (navegador: 4 de 4 subrayados).
- [x] **F5.** El índice se mide con ResizeObserver mediante un ref de función, porque el `nav` no existe en el primer render. Resultado: `--note-index-h` = 91 px y scroll-margin 103 px (navegador).
- [x] **F6.** La columna de datos ya no tiene scroll propio (navegador: `overflow` visible).
- [x] **F7.** `text-balance` en el título de la nota (navegador: el título parte en dos líneas equilibradas).
- [ ] **F8.** «Tipo» no se muestra porque la cita no tiene `appointmentTypeId` (la API devuelve null). Es un problema de datos, no de interfaz, y queda sin tocar.
- [x] **F9.** «De la nota de Granola» se ve bajo «Siguientes pasos», en escritorio y en móvil (navegador).
- [x] **F10.** «Quitar» va en rojo. Al quitar una sola tarea, el aviso ofrece «Deshacer», que la vuelve a agregar (contrato; no probado con una tarea real).
- [x] **F11.** Una tarea vencida muestra «Agregar hoy» y su `title` lo explica. El servidor recibe `dueToday` y pone la fecha de hoy en la zona de la organización; el alta en bloque hace lo mismo (contrato y navegador: «Recibir prólogo» → «Agregar hoy»).

**Controles:** npm test 2134/0 · tsc limpio · eslint 581 (la línea base) · rsc risk nivel 1 · móvil 375: 0 objetivos de menos de 44 px y sin desbordamiento.
- **Revisor de nivel 1:** pidió cambios (2 should-fix y 2 nits). Apliqué los cuatro:
  - El «Deshacer» de «Quitar» vuelve a agregar la tarea vencida con fecha de hoy.
  - Si otra acción está en curso, `decide` avisa.
  - El nombre accesible de «Agregar hoy» contiene el texto visible (WCAG 2.5.3).
  - «Descartar» lleva `aria-busy`.
  - El servidor solo aplica `dueToday` si la fecha guardada ya pasó en la zona de la organización.
- **Después de los arreglos:** npm test 2134/0, tsc limpio y lint limpio.
