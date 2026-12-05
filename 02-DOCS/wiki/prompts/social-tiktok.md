---
type: prompt
title: Prompt — Social Hub: conectar, medir y publicar en TikTok
description: Prompt para Claude Code que integra TikTok en dos partes (A conectar y medir, B publicar condicionada a la elegibilidad de la auditoría). Requiere la fase 0.
tags: [social-hub, tiktok, prompt, asdd]
timestamp: 2026-12-04T00:00:00Z
topic: prompts
---

# TikTok

Requisito previo: [fase 0](social-multired-fase-0.md). Se recomienda hacer antes [YouTube](social-youtube.md).
Las cifras y reglas del prompt vienen del informe del 2026-12-04 y están marcadas para que Claude Code las **confirme** en la documentación oficial. Decisión pendiente tuya: si TikTok no considera elegible a Noxy (agencia que publica para clientes), la publicación directa no se podrá activar y quedaría la vía de borrador (`video.upload`). Por eso la Parte B se detiene a esperar tu decisión.

```
Usa asdd. Feature: conectar cuentas de TikTok a Social Hub, medirlas y, si es viable, publicar. Requisito previo: la fase 0 (base multi-red) ya está hecha. Si no lo está, detente y dímelo.

## 0. Lee primero, sin escribir código
Lee lo que dejó la fase 0 y cómo publica Meta (providers/meta.ts, publisher.ts). Usa source-grounded-development contra la documentación oficial VIGENTE de TikTok for Developers y márcame lo que no puedas verificar. Datos del análisis previo que debes confirmar y no dar por ciertos:
- Scopes por función: user.info.basic (identidad), user.info.profile (perfil), user.info.stats (estadísticas de cuenta), video.list (videos públicos), video.publish (publicación directa), video.upload (borrador que la persona termina en TikTok). Pedir solo los necesarios.
- Vida de tokens: la guía dice 2 horas de access y 180 días de refresh con rotación, pero los ejemplos muestran otros valores. En código usa expires_in y refresh_expires_in de la respuesta; nunca duraciones fijas.
- Sin auditoría de Direct Post solo se publica en SELF_ONLY, con cuentas privadas y un máximo de cinco usuarios de publicación en 24 horas.
- La revisión exige justificar productos y scopes, sitio público con términos y privacidad, y demostración. TikTok considera inaceptable una utilidad privada limitada a cuentas propias o del equipo.
- La UI debe mostrar la cuenta, vista previa, selección explícita de privacidad y consentimiento.
- Archivos alojados en nuestro servidor: PULL_FROM_URL con dominio o prefijo verificado.
- Límites: Display 600 solicitudes por minuto por endpoint; inicialización de Direct Post 6 por minuto por token.
- No está verificado un campo de programación nativa en Direct Post.

## 1. Alcance, en dos partes separadas

### Parte A: conectar y medir (se puede hacer ya)
- Login Kit con state firmado (reusa la utilidad). Scopes mínimos de lectura: user.info.basic, user.info.profile, user.info.stats, video.list. Los de publicar NO se piden en esta parte.
- Guardar access y refresh token con el almacenamiento de la fase 0, usando los vencimientos de la respuesta. Refrescar antes de usar, guardar el refresh rotado de forma atómica (si dos procesos refrescan a la vez, no se pierde el nuevo). Refresh vencido o revocado: la cuenta pasa a «reconectar».
- Revisión de acceso propia de TikTok (no debug_token de Meta).
- Perfil: lo que entregue user.info.stats. Por video: vistas, likes, comentarios, compartidos si los entrega. Lo ausente es «—», nunca 0. No asumir que equivale a lo que muestra Meta: indícame qué métricas coinciden y cuáles no.
- Paginación por cursor con tope por pasada y control de los 600/min. RATE_LIMIT no se repite cada 5 minutos.
- Integrar con Estadísticas de redes, ranking, reporte, PDF, «actualizar ahora» y Videos registrados con las reglas de Meta. Las cifras de TikTok se rotulan como tal.
- Desconexión: revocar el token en TikTok y borrar datos locales. Implementar el callback de borrado o desautorización que TikTok exija, tras verificarlo.
- Actualizar app/privacidad, app/terminos y app/eliminacion-de-datos. .env.example sin valores: TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET, redirect URI.

### Parte B: publicar (condicionada)
Antes de escribir código de publicar, responde en un informe corto y detente a esperar mi decisión:
1. ¿Es Noxy elegible para la auditoría de Direct Post? Noxy es una agencia que publica para sus clientes. Verifica contra las directrices si eso cuenta como producto público o como utilidad privada de equipo, y qué exigiría TikTok (UX, consentimiento, demo).
2. Alternativas: Direct Post vs video.upload (borrador que el creador termina en TikTok). Cuál encaja mejor con un flujo de agencia y qué pierde cada una.
3. Programación: dado que no hay campo nativo verificado, propón cómo programar con nuestro cron, y qué implica para la auditoría que TikTok mencione programación por plataformas externas.

Solo si decido seguir, se diseña así:
- Consultar creator info en el momento de publicar: privacidades permitidas, duración máxima, interacciones. No asumir valores fijos.
- UI conforme a TikTok: cuenta visible, vista previa, privacidad elegida explícitamente (sin valor por defecto que publique en público), interacciones y declaración de contenido comercial si aplica, y consentimiento. Nada de esto se omite ni se rellena solo.
- Subida con PULL_FROM_URL: URL firmada de corta vida bajo el dominio o prefijo verificado. Si Noxy no tiene ese dominio verificado, dime qué hay que hacer.
- Control de 6 inicializaciones por minuto por token, con cola.
- Estado asíncrono: «subido» no es «publicado». Seguir el estado hasta confirmación (polling o webhook, según lo verificado). Guardar publish_id por destino; resultado incierto no se reintenta automáticamente; reintento sin duplicar.
- Mientras la app no esté auditada, solo SELF_ONLY: detectarlo, mostrarlo claro en la pantalla y en el estado del destino, y no aparentar publicación pública.
- Precheck: formato, códecs, tamaño, duración, resolución, límite de caption. Mensajes en español.

## 2. Arquitectura
Un proveedor para métricas y otro para publicar, detrás de la interfaz de la fase 0. Nada de TikTok en archivos de Meta o YouTube. Errores tipificados: NO_PERMISSION, RATE_LIMIT, TOKEN_EXPIRED, UNAUDITED_APP, CONTENT_REJECTED, PROCESSING (esperar y consultar, no resubir), UNCERTAIN, TRANSIENT. Tests de Meta y YouTube siguen pasando.

## 3. Pruebas (node --test, fetch simulado)
Parte A: conectar, refresco con rotación, renovación concurrente, refresh revocado, cursor y rate limit, métricas con campos ausentes, reporte con TikTok rotulado, desconexión con revocación. Parte B (si procede): creator info que restringe privacidad, PULL_FROM_URL, estado asíncrono, fallo de procesamiento, reintento sin duplicar, SELF_ONLY, límite de 6 por minuto, precheck. Review adversarial por tarea y verify al cierre.

## 4. Entregable aparte para mí
Pasos manuales ordenados en TikTok for Developers: crear app, añadir productos y scopes (solo los de la Parte A al principio), redirect URI, verificación de dominio o prefijo de URL, usuarios sandbox, y lo que pide la auditoría (justificación de scopes, URLs de privacidad y términos, video de demo del flujo). Qué funciona sin aprobación y cuánto suele tardar.

## 5. Proceso
specify y clarify primero (una pregunta a la vez, recomendación primero). Entrega la Parte A completa y detente antes de la Parte B hasta que yo decida. Commits locales, sin push a main.
```
