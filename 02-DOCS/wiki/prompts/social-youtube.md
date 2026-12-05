---
type: prompt
title: Prompt — Social Hub: conectar, publicar y medir YouTube
description: Prompt para Claude Code que integra canales de YouTube (conexión, subida reanudable, métricas, borrado) sobre la base multi-red. Requiere la fase 0.
tags: [social-hub, youtube, prompt, asdd]
timestamp: 2026-12-04T00:00:00Z
topic: prompts
---

# YouTube

Requisito previo: [fase 0](social-multired-fase-0.md). Después de este va [TikTok](social-tiktok.md).
Las cifras y fechas de cuota y de políticas del prompt vienen del informe del 2026-12-04 y están marcadas para que Claude Code las **confirme** en la documentación oficial, no para darlas por ciertas.

```
Usa asdd. Feature: conectar canales de YouTube a Social Hub, publicar videos y medirlos. Requisito previo: la fase 0 (base multi-red) ya está hecha. Si no lo está, detente y dímelo.

## 0. Lee primero, sin escribir código
Lee lo que dejó la fase 0 (interfaz de proveedor, almacenamiento de credenciales renovables, registro de cuotas, filtros por red) y cómo conecta Meta (connect.ts, providers/meta.ts, publisher.ts). Usa source-grounded-development contra la documentación oficial VIGENTE de Google/YouTube y márcame lo que no puedas verificar. Datos del análisis previo que debes confirmar y no dar por ciertos:
- Scopes separados: youtube.upload (subir), youtube.readonly (leer el canal), yt-analytics.readonly (Analytics no monetario; la referencia de Analytics exige además youtube.readonly).
- OAuth offline con refresh token. En proyectos externos en modo Testing el refresh token vence normalmente a los 7 días con scopes de YouTube.
- Cuota por defecto: unos 10.000 unidades diarias para los demás métodos, y límites separados de unas 100 subidas y 100 búsquedas al día. Ampliar requiere auditoría.
- Cambio anunciado desde el 2 de noviembre de 2026 sobre videos privados forzados en proyectos no verificados. Verifica el texto exacto y la fecha.
- Política de datos de YouTube API Services: prohíbe combinar datos de la API con los de otras fuentes y exige distinguir su procedencia; exige borrar los datos solicitados cuanto antes y como máximo en 7 días, con reglas propias de revocación y conservación.

## 1. Alcance
### Conexión
- OAuth de Google con state firmado (reusa la utilidad existente), access_type=offline y prompt=consent. Pide solo los scopes necesarios por función. Los de Analytics son opcionales: sin ellos conecta y mide con Data API.
- Elegir canal si la cuenta tiene varios. Guardar el id del canal.
- Guardar refresh token y vencimientos con el almacenamiento de la fase 0, cifrados. Renovar antes de usar. Con invalid_grant la cuenta pasa a «reconectar» sin afectar a otras. En modo Testing, avisar del vencimiento a 7 días con tiempo.
- Revisión de acceso propia de Google (no debug_token de Meta).

### Publicación
- Flujo actual: post con targets, media, precheck, publicar ahora o programado, reintentos, estado por destino. La programación la hace nuestro cron salvo que verifiques programación nativa fiable.
- Campos: título, descripción, etiquetas, categoría, visibilidad, y la declaración de contenido para niños. Miniatura si el canal puede.
- Subida reanudable en tramos entre invocaciones serverless, guardando URI de sesión y offset en el destino. Debe sobrevivir a cortes y a límites de tiempo.
- Cuota de subida: antes de publicar, comprobar contra el registro de cuotas. Si se agota, QUOTA_EXCEEDED, se reprograma al reinicio de cuota y no se reintenta cada 5 minutos.
- Precheck: formato, tamaño, duración, límites de título y descripción. Shorts solo si se puede verificar su criterio; si no, «no verificado».
- Idempotencia: si el video ya subió y falló un paso posterior, el reintento no duplica. Resultado incierto no se reintenta automáticamente.
- Detectar y mostrar si la plataforma fuerza visibilidad privada en este proyecto, sin aparentar que se publicó en público.

### Métricas
- Canal: suscriptores, total de videos, vistas. Por video: vistas, likes, comentarios. Lo ausente es «—», nunca 0.
- Leer por la playlist de uploads (playlistItems + videos.list), no search.list. Contar unidades por llamada, con tope por pasada del cron y diario.
- Analytics por período solo con el scope opcional concedido.
- Integrar con Estadísticas de redes, ranking, «actualizar ahora» y Videos registrados con las reglas de Meta (solo si es único ese día, sin copiar números en vivo al editar, borrado con la cuenta).
- Reportes y PDF: las cifras de YouTube se muestran separadas y rotuladas como YouTube. No se suman con Meta, y cualquier métrica derivada que las mezcle (interacción total, alcance total) debe excluirlas. Dime qué métricas derivadas actuales se verían afectadas.

### Datos y legal
- Sin migración nueva salvo lo que dejó la fase 0. network es String: se habilita YOUTUBE en TypeScript y UI.
- Borrado y revocación: al desconectar, revocar el token en Google. Al pedirse borrado, eliminar los datos de YouTube en el plazo exigido (diseña un trabajo que garantice el máximo de 7 días y deje constancia). Verifica y aplica las reglas de conservación.
- Actualizar app/privacidad, app/terminos y app/eliminacion-de-datos con lo que exige YouTube API Services (verifica el texto requerido).
- .env.example sin valores: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, redirect URI. Tokens nunca en respuestas, logs ni errores.

## 2. Arquitectura
Un proveedor para publicar y otro para métricas detrás de la interfaz de la fase 0. Nada de YouTube dentro de archivos de Meta. Errores tipificados: NO_PERMISSION, RATE_LIMIT, QUOTA_EXCEEDED, TOKEN_EXPIRED, CONTENT_REJECTED, UNCERTAIN, TRANSIENT, cada uno con su acción. Tests de Meta siguen pasando.

## 3. Pruebas (node --test, fetch simulado)
Conectar, elegir canal, refrescar, invalid_grant, renovación concurrente, subida reanudable con corte, publicar OK, fallo tras subir sin duplicar, cuota agotada, resultado incierto, precheck inválido, métricas con campos ausentes, reporte sin mezclar YouTube con Meta, borrado con revocación y constancia del plazo. Review adversarial por tarea y verify al cierre.

## 4. Entregable aparte para mí
Pasos manuales ordenados en Google Cloud Console: proyecto, activar YouTube Data API v3 y Analytics API, pantalla de consentimiento (Testing vs producción), usuarios de prueba, credenciales y redirect URI, si hace falta verificación OAuth según los scopes, y la auditoría de YouTube API Services para ampliar cuota. Qué funciona sin aprobación y qué no.

## 5. Proceso
specify y clarify primero (una pregunta a la vez, recomendación primero). Fases: (1) conectar y medir, (2) publicar. Commits locales, sin push a main.
```
