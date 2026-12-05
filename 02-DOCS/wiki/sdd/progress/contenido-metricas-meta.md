# Progreso — contenido-metricas-meta (entrega 1)

## T001–T006 — 2026-12-04
- status: complete (código y pruebas); T004 migración ESCRITA, NO aplicada
- red→green: cada módulo con su prueba (`metrics-rules`, `meta-insights`, `metrics-collector`, `metrics-ranking`, `metrics-read`, `connect`); las pruebas de `meta-insights` encontraron un error real (la `/` de la ruta se codificaba como `%2F`) que se corrigió
- files: src/lib/social/{metrics-rules,metrics-collector,metrics-ranking,metrics-read,metrics-db.prisma,metrics-read-db.prisma,connect,server}.ts, providers/meta-insights.ts, app/api/social/metrics/ranking/route.ts, src/components/social/SocialRanking.tsx, app/contenido/videos/page.tsx, prisma/schema.prisma, prisma/sql/social-metrics-meta.{up,down}.sql
- risk: tier 2 (migraciones) — pide 3 refutadores y aprobación humana; NO se han ejecutado todavía
- controls: npm test 1266/1266 ✅ · tsc 52 errores (los mismos de antes) ✅ · eslint 0 errores en social/ y videos ✅ · build NO ejecutado (hay un `npm run dev` en :3000 y pisaría su `.next`)
- decision: `page_follows` no se usa; los seguidores de Facebook salen del campo `followers_count` de la página (con fallback a `fan_count`). Alcance diario de página de Facebook: sin dato por ahora (nombre de métrica sin comprobar).
- pendiente de esta entrega (spec): demografía mensual, botón «actualizar ahora», marcar «borrada en la red», verificación manual con cuenta real.

## Revisión tier 2 — 2026-12-04
- migración aplicada con OK de la dueña; verificada (2 tablas, 2 columnas, 0 filas, 4 cuentas intactas)
- review: 3 refutadores (corrección, seguridad, pruebas) → corrección 1 blocker + 3 should-fix + 1 nit; seguridad 3 nits; pruebas 1 blocker + 6 should-fix. Todo verificado contra el código.
- fixed: la pasada no convergía con >10 cuentas (ahora filtra por «sin medir en 20 h»); RATE_LIMIT ya no pide reintento cada 5 min; token que no se abre ya no marca «reconectar» (no toca publicar); respuesta 2xx sin JSON ya no lanza; ids de Meta validados y solo enlaces https; pieceLinks take 1000
- tests added: hito de 30 días, límites exactos de isDue, redondeo, día UTC, respaldo de compartidos, límite exacto de cuentas, guardas de filtros por organización/marca, cascada en la migración, solo lectura
- not fixed (declarado): ranking sobre las 500 publicaciones más recientes (nit); CA4 demografía, CA14 «actualizar ahora», CA13 auditoría sin prueba propia (el recolector no escribe auditoría); lectura sin restricción de rol (igual que accounts) — decisión de la dueña pendiente
- controls: npm test 1279/1279 · tsc 52 (igual que la base) · eslint 0 errores

## Actualizar ahora, permiso de lectura, gráficos y PDF — 2026-12-04
- permiso nuevo `insights` («Estadísticas de redes») en `PERMISSION_MODULES`: aparece solo en /settings/equipo; `/api/social/metrics/*` → insights (antes que /api/social → content). Owner y Admin lo tienen; Member no, salvo asignación. La pantalla muestra «no tienes permiso» ante un 403.
- POST /api/social/metrics/refresh: `runFor(org, marca)`; una cuenta medida hace <10 min se rechaza (429); `claim` atómico evita doble medición por dos clics; solo GET a Meta.
- GET /api/social/metrics/report (7/30/90 días): totales (sin dato = null), seguidores por red, alcance diario, por tipo, top 5. Gráficos SVG (`charts.tsx`) y PDF con jsPDF (`metrics-pdf.ts`) comparten la geometría (`chart-geometry.ts`). PDF verificado generándolo y abriéndolo.
- controls: npm test 1300/1300 · tsc 52 (igual) · eslint 0 errores · build no ejecutado (dev en :3000)
- sin migración nueva.
- pendiente: demografía mensual; refutadores del segundo lote no ejecutados (permiso nuevo = zona de auth).

## Revisión tier 2, lote 2 — 2026-12-04
- 3 refutadores sobre 54b3e85: seguridad sin hallazgos (1 nit de producto: insights necesita también content para abrir /contenido/videos — decisión de la dueña pendiente); corrección 3 should-fix + 3 nits; pruebas 4 should-fix + 4 nits.
- fixed (dbfebb8): PDF solo con el reporte vigente; reserva de 2 min en «actualizar ahora» (antes 10); aviso de cuentas fallidas; error de reporte con reintento; texto seguro en PDF; barras y ejes.
- tests added: filtro por org/marca y claim atómico en metrics-db (guardas), validación y 429 de las rutas (guardas), períodos permitidos, borde del rango, orden, desempates, geometría, permiso insights.
- controls: npm test 1312/1312 · tsc 52 (igual) · eslint 0 errores
- not fixed: periodOf usa el día UTC (coherente con las fotos diarias); la atomicidad del claim se verifica por guarda de código fuente, no contra la base real.

## Videos registrados integrado — 2026-12-04
- migración `prisma/sql/videos-social-link.{up,down}.sql` (Video.socialPostMetricId único + Video.source) ESCRITA, NO APLICADA: el sistema bloqueó aplicarla porque el mensaje de la dueña autorizó construir, no aplicar. Hay que aplicarla ANTES de desplegar este commit.
- savePost crea o enlaza el video (solo REEL/VIDEO); enlaza con un video manual solo si hay exactamente uno de la misma marca, red y día (Cancún); números en vivo por `mergeLive` en /api/videos y /api/videos/weekly (Mejor/Peor 20 % los incluyen); desconectar borra los automáticos de esa cuenta.
- controls: npm test 1322/1322 · tsc 52 (igual) · eslint 0 errores · sin revisión tier 2 todavía (migración)
- limitación: borrar un video automático lo vuelve a crear la próxima medición si su publicación aún está en hitos (≤30 días).

## Revisión tier 2 de Videos registrados — 2026-12-04
- migración videos-social-link APLICADA con el OK de la dueña (2 columnas + índice único; Video tenía 0 filas).
- 3 refutadores sobre 17c1169: seguridad 2 should-fix; corrección 4 should-fix; pruebas 3 should-fix.
- fixed: editar un video enlazado ya no copia números en vivo (stripLive); borrar una marca borra sus videos automáticos; borrar cuenta en transacción; el enlace con un manual se decide tras medir toda la cuenta y solo si ese día hay una sola publicación medida (antes podía enlazar el manual de un Reel con otro); si el enlace pierde la carrera se crea el video; syncVideo con puerto inyectado y 7 pruebas de comportamiento; bordes de Cancún y de título.
- not fixed (a decir a la dueña): un video borrado a mano reaparece mientras su publicación se siga midiendo (≤30 días); /api/videos lee solo 500 filas; un video manual enlazado mezcla alcance manual con compartidos en vivo si la red no da alcance.
- controls: npm test 1335/1335 · tsc 52 (igual) · eslint 0 errores en social/componentes/videos
