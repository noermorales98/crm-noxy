---
author: Noeli
branch: main
status: done
---
# Extraer: sombra overlay, Índigo a token y botón compartido

## Intent
`/impeccable extract`: llevar al sistema de diseño lo que se repetía a mano, para que cambie en un solo sitio y respete el tema personal.

## Scope
- **A.** Token `--shadow-overlay` (clase `shadow-overlay`) en lugar de la sombra `0 8px 8px rgba(11,11,24,0.10)` escrita a mano.
- **B.** Índigo escrito a mano (`#3545D6`) en piezas de interfaz del CRM privado → tokens del tema (`action-primary`, `action-ink`, `focus`).
  Fuera: gráficas, colores de categoría (calendario, mapa de acciones del asistente), el donut de la base de conocimiento y la landing pública.
- **C.** Componente `<Button>` (`src/components/ui/Button.tsx`) y `buttonClass()` como única fuente; `btnPrimary` de `crm-ui.ts` deriva de él. Migrar los botones primarios dibujados a mano.

## Checklist
- [x] A: token en `@theme` y `.crm-floating-menu`; 26 usos en 19 archivos migrados — prueba: `npm test`.
- [x] B: 6 pantallas (calendario de contenido, publicar en redes, tarjeta de acción y burbuja del asistente, selector de modelo, correo) — prueba: `npm test`.
- [x] C: `Button` + `buttonClass` + pruebas `button-class.test.ts` — prueba: `npm test`, `tsc` sin errores nuevos.
- [x] C: 88 botones migrados a `<Button>` (67 de la primera búsqueda + 21 que tenían atributos en varias líneas) — prueba: `npm test`, lint sin errores nuevos, navegador en la landing.
- [x] DESIGN.md: token `--shadow-overlay` en Elevation, regla del `<Button>` en Buttons y fila en el registro de enmiendas.

## Evidence
- Línea base: 1424 pruebas, 0 fallos.
- Tras A y B: 1424 pasan. Pruebas de contrato actualizadas para pedir el token en vez del literal (`ui-contract`, `crm-surface-style`, `redesign-contract`).
- Tras crear C: 1428 pasan (4 nuevas). `crm-theme-integration-contract` lee ahora las clases del botón en `button-class.ts`.

- Tras migrar: 1428 pasan, 0 fallan. `tsc`: sin errores en código de la app (los 54 restantes están en pruebas y en `.next`, previos). ESLint: 184 errores, todos previos (`no-explicit-any`, un `display-name`); ninguno nuevo.
- Navegador (landing pública, «Pide una demo»): Índigo `rgb(53,69,214)`, texto blanco, radio 10px, 40px en escritorio y 44px en móvil, hover Discord `rgb(83,99,238)`, `type="submit"` conservado, consola sin errores. `shadow-overlay` calcula `0 8px 8px rgba(11,11,24,0.1)`.
- Iconos en blanco fijo dentro de botones del tema pasan a `currentColor` (calendario de contenido, publicar en redes) o a `text-action-primary-foreground` (bóveda).

- Navegador con sesión (tema Plata, ancho 475px): «Nueva tarea» y «Crear tarea» (/tasks), «Agregar contacto» (/contacts), «Agregar» y «Guardar cambios» (deal), «Enviar» (/emails) usan el color del tema `rgb(85,91,110)`, radio 10px y 44px; `flex-1` y la posición se conservan. «Redactar con IA» usa `action-ink` del tema.

## Límites
- No se vieron: la bóveda con credenciales (no hay ninguna guardada) ni el botón «Personalizar» del panel (solo en modo edición). Cambios visuales esperados: hovers negros/Obsidiana/opacidad pasan al hover del tema, `rounded-lg` pasa a 10px y los botones compactos (h-8, h-9) suben a 40/44px.
- Fuera del Button a propósito: selectores, toggles y calendarios; las burbujas redondas del asistente; el botón de la barra de página (`PageControls`); el formulario público `/form` (sin movimiento); el diálogo de confirmación (`ConfirmContext`, variantes roja y ámbar); «Copiar» del enlace de cita y «+ Agregar» de ideas (cambian a verde al confirmar); el botón flotante de comentarios de la KB pública.
- El botón flotante «Personalizar» del panel perdió su forma de píldora y su sombra.
- `cn` solo concatena: para ocultar por tamaño usa `max-lg:hidden`, no `hidden lg:inline-flex`.

- Encontrado al revisar, previo a este cambio: el pie de «Nuevo correo» desborda 72px a 475px de ancho (547px de contenido) y deja «Enviar» fuera de la pantalla en móvil.

## Ajuste: pie de «Nuevo correo» en móvil y escritorio
- Causa: cinco botones con texto en una fila sin salto; desbordaba 72px a 475px y también en escritorio (el diálogo mide 576px y el contenido ~635px). Además el pie vive dentro de la zona con scroll del formulario.
- Ahora: la fila salta de línea (`flex-wrap`), el grupo de envío va a la derecha (`ml-auto`), y en móvil «Adjuntar», «Programar» y «Guardar borrador» muestran solo el icono (el nombre sigue para lectores de pantalla y en el tooltip). Todos los controles miden 44px en móvil. El pie queda fijo abajo (`sticky bottom-0`) con el mismo tinte, opaco.
- Prueba en navegador: 375px → una fila, sin desbordar, «Enviar» a 12px del borde; con el campo de fecha abierto, tres filas sin desbordar. 1280×800 → dos filas, todo visible, «Enviar» dentro del diálogo. Consola sin errores. `npm test`: 1428 pasan.
- Texto al enviar: el botón decía «Guardando...». Ahora dice «Enviando…», o «Programando…» si el correo lleva fecha programada (aprobado en la sesión del 2026-12-15).

## Next
Nada pendiente de esta funcionalidad.
