---
author: Noeli
branch: feat/videos-rediseno
status: in-progress
---

# Rediseño de /contenido/videos: panel de estadísticas y hoja de cálculo

## Intent
Que /contenido/videos se lea de un vistazo: minimalista, fácil de usar para personas no técnicas, con estadísticas de nombres claros, gráficos de varios tipos y una tabla compacta con aspecto de hoja de cálculo (tipo Excel).

## Scope
- Lógica pura nueva `src/lib/video-dashboard.ts` (periodos, totales, comparativa, series, grupos, mejor/peor 20 %, conclusiones en lenguaje llano, orden).
- Gráficos SVG propios `src/components/videos/` (sin librería nueva): área, dona, barras horizontales, columnas, barra apilada 100 %, minigráficos.
- Página reorganizada en pestañas: Resumen · Hoja de videos · Redes conectadas.
- Hoja: filas de 32 px, cuadrícula completa, números de fila, cabecera fija, orden por columna, búsqueda, filtro por plataforma, barras de datos y escala de color en «Interacción», fila de totales.
- Se mantienen: importar CSV/PDF, agregar/editar, desde calendario, selección y borrado por lotes, Estadísticas de redes.
- Ronda 2 (pedida tras la primera revisión):
  - Selector de periodo único para las tres pestañas, con «Personalizado» (desde–hasta). El reporte y el ranking de redes lo obedecen (`desde`/`hasta` en `/api/social/metrics/report` y `/ranking`).
  - Periodo inicial automático: el más corto que tenga videos.
  - Gráficos nuevos: mapa de calor día × franja (hora de Cancún), plataformas cara a cara, dispersión alcance × interacción.
  - «Me gusta» en la hoja y en «¿Cómo reacciona la gente?»; formato tomado del tipo medido por la red cuando falta.
  - Tipos de Meta en palabras claras (`mediaTypeLabel`: Carrusel, Álbum de fotos, Foto, Reel…) en el ranking, el PDF y un nuevo bloque «¿Qué tipo de publicación funciona mejor?» con unidades (publicaciones, vistas, vistas por publicación).
  - Datos de ejemplo con un interruptor: solo en pantalla, nunca se guardan (la base de datos es la de producción).
- Ronda 3:
  - Selector de cliente único arriba (Todos, cada cliente con su número de videos, Sin cliente). Filtra resumen y hoja; la pestaña de redes usa el mismo cliente.
  - El cliente elegido se guarda en el navegador (`localStorage`, clave `noxy.videos.cliente`) y se restaura al volver si sigue existiendo.
  - El periodo al entrar es siempre 30 días (se quita el periodo automático).
- Ronda 4:
  - Hoja: sin casilla en la cabecera; la fila se selecciona pulsando su número (como Excel). Punto de color por red: YouTube rojo, Instagram morado, TikTok negro, Facebook azul.
  - Un solo botón «Acciones» con apartados: Agregar videos · Reportes (PDF, CSV) · Inteligencia artificial (asistente).
  - Ficha de publicación al pulsarla (hoja, resumen y ranking de redes): portada, cifras con nombres claros y «En pocas palabras» (`post-story.ts`).
  - Portadas servidas por el CRM: `GET /api/social/metrics/thumbnail/:id` (permiso «insights» por la ruta, atada a la organización, solo HTTPS de servidores de Meta, tope de 5 MB).
  - IA: `POST /api/videos/ai-report` → resumen para el cliente + ideas (`video-ai.ts`; si falla, reglas del CRM). Tarjeta en el resumen y «Seguir en el asistente»: el asistente recibe cliente, periodo y cifras como contexto de página.
  - Reporte PDF personalizable (`video-report-pdf.ts`, `ReportDialog`): 6 paletas o colores propios, nombre y logo de la agencia, logo del cliente o sus iniciales, secciones a incluir, resumen e ideas editables, vista previa de la portada. Marca guardada en el navegador; logo del cliente, por cliente. La pestaña de redes usa este mismo reporte.
- Ronda 5 (portada del PDF):
  - 4 plantillas de portada (Clásica, Color completo, Dividida, Minimal) con miniaturas reales para elegir.
  - Gráficos de fondo (círculos, ondas, puntos, diagonales, cuadrícula, formas) con color (principal, acento u otro) y opacidad 0–60 %. Transparencia real en el PDF.
  - Logo de tu empresa: «Mi logo de Noxy» (el de Cotizaciones; el isotipo con color automático o elegido), «Otro logo» (subir) o «Sin logo» (sale el nombre).
  - Marca del cliente: iniciales, uno de 25 iconos, o logo (subido o desde un enlace; si el sitio no deja usar la imagen, se avisa).
  - Una sola descripción de la portada (`report-cover.ts`) dibuja el PDF y la vista previa en SVG: lo que se ve es lo que se descarga.
- Ronda 6 (diálogo del reporte; el PDF quedó aprobado): portada grande en vivo a la izquierda y tres pestañas a la derecha (Diseño · Logos · Contenido). Paletas como círculos, colores propios tras «Personalizar», fondos como muestras visuales con color e intensidad, selectores segmentados para los logos, interruptores para las páginas.
- Fuera de alcance: escritura en la base de datos; edición en línea de celdas.

## Checklist
- [x] Pruebas de `video-dashboard` en verde (`npm test`)
- [x] `tsc` sin errores nuevos en los archivos tocados
- [x] `eslint` limpio en los archivos tocados
- [x] `next build` OK
- [ ] Revisado en el navegador (escritorio y móvil): pendiente, sin herramientas de navegador en la sesión

## Evidence
- 2026-12-07 · `npm test`: 1347 pruebas, 1347 en verde, 0 fallos (10 nuevas en `src/lib/video-dashboard.test.ts`).
- 2026-12-07 · `npx tsc --noEmit`: 0 errores en `app/contenido/videos`, `src/components/videos`, `src/lib/video-dashboard`.
- 2026-12-07 · `npx eslint` sobre los archivos tocados: sin avisos.
- 2026-12-07 · `npx next build`: compila; la ruta /contenido/videos se genera.
- 2026-12-07 · Diagnóstico de solo lectura en la base: 22 videos (todos medidos por el CRM), el último del 7 nov 2026, sin gancho, formato ni duración. Por eso el periodo de 30 días salía vacío.
- 2026-12-07 · Ronda 2: `npm test` 1358 de 1358 en verde (nuevas: periodo personalizado, mapa de calor, comparativa, consulta de redes, datos de ejemplo, ranking con periodo, `periodFromDates`, `mediaTypeLabel`). `tsc`: 0 errores en los archivos tocados. `next build`: compila. Lint: solo avisos que ya existían (`as any` en `app/api/videos/route.ts` y `<img>` en `SocialRanking`).

- 2026-12-07 · Ronda 3: lectura de la base: los 22 videos están ligados a «Noxy Digital»; hay 5 clientes de contenido. `npm test` 1359 de 1359 en verde (nuevas: `filterByClient`, `restoreClient`). `tsc`: 0 errores en los archivos tocados. Lint limpio en los archivos tocados. `next build`: compila.

- 2026-12-07 · Ronda 4: `npm test` 1372 de 1372 en verde (nuevas: `post-story`, `video-ai`, `report-branding`, `video-report-pdf` que genera el PDF de verdad, `thumbnail-host`, y la ruta nueva clasificada en `access.test.ts`). PDF de muestra generado y revisado página por página (portada, resumen con gráficos, destacadas, ideas y glosario). `tsc`: 0 errores en los archivos tocados. Lint limpio en los archivos tocados. `next build`: compila.
- 2026-12-07 · Ronda 5: `npm test` 1378 de 1378 (nuevas: `report-cover` y marca/plantilla en `report-branding`). Las 4 plantillas con 6 fondos distintos se generaron en PDF y se revisaron como imagen; se corrigió la fecha que chocaba con los puntos en «Dividida». `tsc` y lint limpios en los archivos tocados. `next build` compila.
- 2026-12-07 · Ronda 6: `npm test` 1378 de 1378; `tsc` y lint limpios en `src/components/videos/`; el servidor de desarrollo compila la página.

## Next
Revisión visual por la persona en http://localhost:3100/contenido/videos (resumen con datos reales en 90 días, datos de ejemplo, periodo personalizado, pestaña de redes); luego commit local en `feat/videos-rediseno`.
