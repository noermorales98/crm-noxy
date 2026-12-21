---
author: Noeli
branch: main
status: in-progress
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

## Next
Revisor de nivel 1, después commit local. Sin push.
