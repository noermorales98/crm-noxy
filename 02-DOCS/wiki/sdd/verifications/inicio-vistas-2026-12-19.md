---
type: verification
feature: inicio-vistas
task: T008
timestamp: 2026-12-19
---
# Verificación T008 — inicio-vistas (navegador y base local)

Entorno: servidor de desarrollo del worktree (`next dev`, puerto 3010) contra la base **local** `noxy_local` (`localhost:3306`), con la sesión ya iniciada en el navegador del panel. La base de producción no se tocó. Tras la prueba: 0 vistas, preferencias con `activeViewId` nulo, servidor parado, `.claude/launch.json` revertido y `.env` temporal borrado.

## Resultado por criterio

| AC | Qué se comprobó | Resultado |
| --- | --- | --- |
| AC1 | Inicio sin vistas guardadas muestra «Mi día · Ventas · Contenido» (ids `preset:*`) y la lectura no escribe filas | ✅ observado (0 filas tras cargar) |
| AC3 | Quitar «Tasa de cierre» en «Ventas» → solo cambia «Ventas» (6 widgets); «Mi día» (9) y «Contenido» (6) intactas; preferencia antigua intacta (9) | ✅ consultado en la base |
| AC4 | Cambiar a «Ventas», recargar → abre en «Ventas» (`PUT /api/dashboard-views/active` 200) | ✅ observado |
| AC5/AC6 | Crear «Seguimiento» con teclado (Enter) → aparece en el selector, 201, foco vuelve a «Nueva vista» | ✅ observado |
| AC10 | Antes/después de la migración: rollback y reaplicación del SQL en la base local; «Mi día» recoge el diseño antiguo (9 widgets) y no se escribe nada hasta la primera acción | ✅ observado |
| AC11 | Sin el esquema (rollback): Inicio carga el diseño antiguo, sin selector, sin pantalla de error y con aviso discreto | ✅ observado (el aviso se añadió tras ver que faltaba, ver hallazgos) |
| AC12/AC13 (borrar) | Menú ⋯ con Renombrar / Restaurar / Borrar (44 px); Borrar abre confirmación con foco en «Cancelar»; Escape cierra y el foco vuelve al ⋯; no se borra nada | ✅ observado |
| AC16 | Widget «Publicaciones de la semana» en «Contenido» con datos reales, agrupado por cliente | ✅ observado |
| Regla 22 | Sin desplazamiento horizontal del documento tras corregir el texto `sr-only` de «Ver todo» | ✅ tras la corrección (ver hallazgos) |

Objetivos táctiles del selector: 44 px (`min-h-11`); 36 px desde `lg`, igual que `Segmented`.

## Almacén y servicio contra MySQL real (script de integración)

Se ejercitaron el almacén Prisma y el servicio reales (no los falsos en memoria). Resultado final en tres pasadas seguidas:
lectura sin filas → 3 virtuales; la lectura no escribe; crear materializa 3 + 1; duplicado sin acentos ni mayúsculas rechazado; renombrar recorta; guardar filtra ids desconocidos; restaurar; la activa se recuerda; **tope de 8 con 6 creaciones simultáneas desde 7 vistas → 8 filas, 1 aceptada, 4 rechazadas por `limit`**; borrar la activa mueve la activa; aislamiento por organización y por persona (id ajeno → `not-found`); **borrado simultáneo de todas las vistas → queda 1**.

## Hallazgos de esta verificación (corregidos)

1. **El bloqueo no servía bajo REPEATABLE READ.** La primera ejecución dio 9 filas con tope 8 y 0 vistas tras borrados simultáneos: el `SELECT` previo del `upsert` fijaba la instantánea antes de ganar el `FOR UPDATE`. Corregido abriendo la transacción en `READ COMMITTED` (`237148c`) y cubierto con contrato de fuente.
2. **Desbordamiento horizontal de +87 px** (a 537 px) por el `<span class="sr-only">` de «Ver todo», `absolute` dentro de una fila con `overflow-x-auto` que no era su bloque contenedor. Código anterior, destapado por vistas con más pestañas. Corregido con `relative` en la fila (`1c1f60e`), con prueba de contrato.
3. **Faltaba el «aviso discreto» de AC11** (el plan solo ocultaba el selector). Añadido con `role="status"` (`edbf890`).

## Observaciones sin corregir

- Tras crear una vista, la vista activa sigue siendo la anterior (la spec dice «When la abre»). Anotado en la cola de decisiones para la persona.
- En este servidor de desarrollo aparece un contenedor oculto `div[hidden][id^="S:"]` de React (streaming de Suspense) también en rutas ajenas a Inicio; no se ve ni afecta al lector de pantalla; no existe en el servidor de la carpeta principal. Sin investigar a fondo.
- La consola muestra un error de un script anónimo (`getComputedStyle` sobre un valor que no es elemento) que no viene del código de la aplicación.
- Capturas hechas a 537 px (ancho real del panel) y 1280×800 con emulación; la emulación a 375×812 de este panel reporta un viewport de 624 px y recorta la captura, así que 375 px se comprobó con medidas del DOM y no con captura. No se comprobó en un móvil real.
- Dos pestañas de la misma persona guardando a la vez no se probaron en el navegador (sí las escrituras simultáneas en el script de integración).

## Correspondencia con los AC de la spec aprobada (revisión de cierre)

La tabla de arriba usa la numeración de AC del plan; esta usa la de la spec. U = prueba unitaria o de contrato con falsos en memoria; N = observado en navegador o contra MySQL local.

| AC de la spec | Evidencia | Nivel |
|---|---|---|
| AC1 migración a «Mi día» | U + N (rollback y reaplicación con 1 preferencia local de 9 widgets) | Real, pero con una sola persona y no una copia con diseños reales |
| AC2 vistas de partida | U + N | Real |
| AC3 guardar en la vista activa | U + N (consultado en la base) | Real |
| AC4 recordar la última | U + N (recarga) | Real |
| AC5 no borrar la última | U + contrato de menú; en navegador solo se vio el menú sin «Borrar» | Débil |
| AC6 tope de 8 | U + script MySQL con 6 creaciones simultáneas; el mensaje no se vio en la interfaz | Parcial |
| AC7 crear desde punto de partida | U (copia sin referencias compartidas); en navegador se creó, sin comprobar que editarla deje la original intacta | Parcial |
| AC8, AC13 nombres | U + script MySQL; el rechazo no se observó en la interfaz | Parcial |
| AC9 restaurar | U; en navegador solo se vio la entrada del menú | Parcial |
| AC10 widget de la semana | U + N con datos reales agrupados por cliente; no se observó que una pieza de otra semana quede fuera con datos reales | Parcial |
| AC11 lectura caída | N con la tabla ausente (rollback); la rama «tabla presente y lectura fallida» solo con U | Parcial |
| AC12, AC14 | Solo U | Débil |
| AC15 permiso de Contenido | U de `gateByPermission` y contrato de fuente; nunca se ejecutó con un rol sin Contenido | Débil |
| AC16 selector a 375 px | Contrato de clases y medidas de DOM a 537 px; sin captura a 375 px ni en móvil real | Débil |

Evidencia que la spec pedía y NO se entregó: capturas a 1440×900 y 375×812, recorrido de teclado completo con flechas, un `/impeccable critique` nuevo y una copia de la base con diseños reales. Quedan como pendientes para la dueña (aceptar la excepción o pedirlos).

## Hallazgo de la revisión de cierre, corregido

`PATCH /api/dashboard-preferences` volcaba el diseño antiguo sobre la vista activa real cuando la página había caído al diseño antiguo por un fallo transitorio de lectura con la tabla presente. Corregido: el cliente sin vistas envía `?legacy=1` y la ruta no llama a `saveToActiveView` en ese caso. Cubierto por contrato de fuente; no se probó con un fallo de lectura real.

