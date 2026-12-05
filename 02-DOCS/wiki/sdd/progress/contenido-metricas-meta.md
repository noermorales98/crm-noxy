# Progreso — contenido-metricas-meta (entrega 1)

## T001–T006 — 2026-12-04
- status: complete (código y pruebas); T004 migración ESCRITA, NO aplicada
- red→green: cada módulo con su prueba (`metrics-rules`, `meta-insights`, `metrics-collector`, `metrics-ranking`, `metrics-read`, `connect`); las pruebas de `meta-insights` encontraron un error real (la `/` de la ruta se codificaba como `%2F`) que se corrigió
- files: src/lib/social/{metrics-rules,metrics-collector,metrics-ranking,metrics-read,metrics-db.prisma,metrics-read-db.prisma,connect,server}.ts, providers/meta-insights.ts, app/api/social/metrics/ranking/route.ts, src/components/social/SocialRanking.tsx, app/contenido/videos/page.tsx, prisma/schema.prisma, prisma/sql/social-metrics-meta.{up,down}.sql
- risk: tier 2 (migraciones) — pide 3 refutadores y aprobación humana; NO se han ejecutado todavía
- controls: npm test 1266/1266 ✅ · tsc 52 errores (los mismos de antes) ✅ · eslint 0 errores en social/ y videos ✅ · build NO ejecutado (hay un `npm run dev` en :3000 y pisaría su `.next`)
- decision: `page_follows` no se usa; los seguidores de Facebook salen del campo `followers_count` de la página (con fallback a `fan_count`). Alcance diario de página de Facebook: sin dato por ahora (nombre de métrica sin comprobar).
- pendiente de esta entrega (spec): demografía mensual, botón «actualizar ahora», marcar «borrada en la red», verificación manual con cuenta real.
