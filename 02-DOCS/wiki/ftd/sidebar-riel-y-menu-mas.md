---
author: Noeli
branch: ui-sidebar-menu
status: done
---

# Sidebar con riel de modos y menú «Más» con buscador

## Intent
Propuestas S1 + M1 elegidas por la dueña. En el sidebar, los modos eran iconos sin nombre (había que pasar el cursor) y debajo de la lista quedaba mucho vacío. En el menú «Más» del móvil, los nombres salían recortados («Citas Agen..») y la hoja medía dos pantallas.

## Scope
- `src/components/Sidebar.tsx` (expandida, escritorio):
  - A la izquierda, un riel de 80px con los modos en vertical y su nombre debajo del icono (Trabajo, Ventas, Correo, Biblioteca, Contenido). Flechas ↑↓ cambian de modo.
  - A la derecha, el nombre del modo, su lista y **Recientes**: las últimas 4 fichas abiertas (deal, contacto, empresa, formulario, proyecto, cotización, doc, cliente, campaña).
  - Ancho 288px (antes 240) para que quepan los nombres. Contraída (⌘B) sigue igual: riel de 64px.
- `src/lib/recent-visits.ts` (+ prueba): qué rutas cuentan como ficha, orden y tope; se guarda en `localStorage` (`noxy.recent-visits`) con el título que pone cada pantalla.
- `src/components/MobileMoreSheet.tsx` (móvil):
  - Buscador arriba (sin tildes ni mayúsculas); el teclado no se abre solo en pantallas táctiles.
  - Un bloque por modo (sin el segundo nivel «Principal», «Agenda»), filas de 44px con icono y **nombre completo** en dos columnas.
  - Al pie: cuentas y «Personalizar barra inferior» (mismo modo de edición que antes).

## Checklist
- [x] 1280px: los 5 nombres del riel caben sin recortes; Recientes aparece tras abrir un formulario.
- [x] Correo: sus carpetas y cuentas siguen bajo «Correo».
- [x] Contraer y expandir: 64px ↔ 288px.
- [x] 375px: ningún nombre recortado; la hoja recibe el foco (sin teclado); «cita» filtra a Citas Agendadas y Tipos de Cita.
- [x] `npm test` en verde (3 pruebas nuevas).

## Evidence
Servidor del worktree en el puerto 3001. La hoja pasó de 1382px de contenido a 979px (visible: 730px).

## Next
- Contadores en el riel o en la lista (deals que necesitan atención, cotizaciones por vencer): hoy solo existe el de correos sin leer; necesitan una consulta nueva.

## Revertido (sidebar de escritorio)
A la dueña no le gustó el riel en PC: `Sidebar.tsx` vuelve a la versión de 9070c74 (iconos arriba, 240px). El menú «Más» del móvil se queda. `src/lib/recent-visits.ts` queda sin usar por ahora, listo para una idea de «Recientes».
