---
author: Noeli
branch: main
status: in-progress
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
- [ ] C: migrar los 67 botones primarios a mano — prueba: `npm test` y revisión en navegador.
- [ ] DESIGN.md: anotar el token y el componente.

## Evidence
- Línea base: 1424 pruebas, 0 fallos.
- Tras A y B: 1424 pasan. Pruebas de contrato actualizadas para pedir el token en vez del literal (`ui-contract`, `crm-surface-style`, `redesign-contract`).
- Tras crear C: 1428 pasan (4 nuevas). `crm-theme-integration-contract` lee ahora las clases del botón en `button-class.ts`.

## Next
Migrar los botones primarios dibujados a mano y verificar en el navegador.
