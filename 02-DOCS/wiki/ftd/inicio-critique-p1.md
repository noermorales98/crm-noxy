---
author: Noeli
branch: main
status: in-progress
---
# Inicio: los 4 P1 de la crítica del 2026-12-20

## Intent
Corregir F1–F4 de `.impeccable/critique/2026-12-20T01-01-05Z__app-page-tsx.md` (23/40): «Hoy» come el primer pliegue en las tres vistas (F1), «Contenido» invisible en móvil (F2), «Publicaciones de la semana» sin fecha ni estado (F3) y la vista «Contenido» que casi no es de contenido (F4).

## Scope
- Dentro: F1 (máximo de filas de «Hoy» de 5 a 3), F2 (selector a 390 px), F3 (estado y fecha en el widget), F4 (preset de «Contenido» con los widgets de contenido que ya existen) y el permiso de Contenido en los fetchers que ese preset vuelve visibles por defecto.
- Fuera: los 19 P2 y 9 P3 (F5–F35), el rediseño de «Hoy» y el SQL (no cambia el esquema).
- Decisiones de la dueña al pedir «Los 4 P1»: F4 cambia la tabla de diseños de partida de la spec `inicio-vistas` (línea 100) y F1 cambia el «máximo cinco filas» de la spec `inicio-hoy`; ambas se anotan como revisión.

## Checklist
- [ ] F1 · `MAX_ROWS` de `src/lib/today.ts` en 3, con «Ver N más» por destino; prueba: 8 elementos → 3 filas + enlaces.
- [ ] F2 · a 390 px las tres vistas caben o hay pista clara de la tercera; «Nueva vista» pasa a botón de icono de 44 px por debajo de 640 px; prueba de contrato + medida en navegador.
- [ ] F3 · cada cliente muestra su peor estado (atrasada/pendiente/publicada) en texto, no solo un punto; prueba de la función pura.
- [ ] F4 · preset «Contenido» = widgets de contenido existentes; los fetchers de contenido devuelven vacío sin permiso; prueba de comportamiento con `access.content = false`.
- [ ] `npm test`, `tsc`, eslint ≤ 581, `npm run build` y comprobación en navegador (390 y 1280).

## Evidence
(vacío)

## Next
Repartir F1+F2 y F3+F4 en dos agentes, verificar yo cada resultado y comprobar en navegador.
