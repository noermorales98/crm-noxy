---
author: Noeli
branch: main
status: done
---

# Un solo scroll: el sidebar no se mueve

## Intent
Había un scroll de más y, al usarlo, el sidebar se movía.

## Causa
Los textos ocultos para lectores de pantalla (`sr-only`) son absolutos. El marco no tenía posición, así que no los recortaba y la página entera crecía (en Inicio, 815 px en una ventana de 800).

## Scope
- `DashboardShell.tsx`: el marco pasa a `relative` y `overflow-clip`. Vale para todas las pantallas privadas.
- No cambia el scroll del contenido ni el de la lista del sidebar cuando no cabe.

## Checklist
- [x] Fallo reproducido en el navegador.
- [x] Marco corregido, con prueba de contrato.
- [x] Comprobado en escritorio y móvil.

## Segunda vuelta: cabecera de pestañas de Inicio
Señalado por Noeli: «Últimos contactos · Próximas citas · Tareas pendientes» tenía su propio scroll vertical. Cada pestaña llevaba un margen de −1 px (`-mb-px`) dentro de una fila deslizable, y ese píxel lo creaba.

- [x] Margen quitado en `DashboardWidgets.tsx`, con prueba de contrato.
- [x] El mismo margen, quitado en las pestañas del proyecto público (`PublicProjectHeader.tsx`).
- [x] La tabla vacía ya no fuerza 720 px de ancho, así que no saca barra horizontal. Con filas, el ancho mínimo sigue.

## Límites
- Las medidas se tomaron con la base local apagada. Con datos solo se vio Inicio, sin scroll de página.
- Sin ver: el asistente, Docs, Correo y las fichas de detalle.

- La página del proyecto público no se ha abierto: se midió una copia de su fila de pestañas.
- La tabla con filas no se ha visto; su clase no cambia.

## Evidence
- Segunda vuelta: cabecera y tabla vacía sin scroll a 1280, 700 y 375 px, en las tres pestañas. `npm test` 2568 en verde, 24 omitidas; `tsc` y `eslint` limpios.
- `localhost:3000`: la página mide lo mismo que la ventana en Inicio, Contactos, Tareas, Pipeline, Proyectos y Apariencia (1280 × 800), y en Inicio y Tareas (375 × 812). El sidebar sigue en 0 px al bajar el contenido.
- `npm test`: 2566 en verde, 24 omitidas. `tsc` limpio; `eslint` sin errores. `next build` no ejecutado.
- Volver atrás: `git revert` del commit.
- Antes de subir (2026-12-28): `npm test` 2569 y `app/**/*.test.ts` 22 en verde (24 omitidas), `tsc`, `eslint` de lo tocado y `next build` correctos. `npm audit --omit=dev`: 33 avisos en dependencias, los mismos de antes, sin tratar. Sin cambios de esquema.
