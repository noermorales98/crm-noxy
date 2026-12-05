---
type: prompt
title: Prompt — Social Hub multi-red, fase 0 (base común antes de TikTok y YouTube)
description: Prompt para Claude Code que separa lo que hoy asume que todo es Meta, sin añadir redes nuevas. Va primero y es obligatorio.
tags: [social-hub, tiktok, youtube, prompt, asdd]
timestamp: 2026-12-04T00:00:00Z
topic: prompts
---

# Fase 0: base multi-red

Orden de ejecución: **fase 0 → YouTube → TikTok**. Ver [YouTube](social-youtube.md) y [TikTok](social-tiktok.md).
Se pega tal cual en Claude Code. Los datos de la sección «Hechos verificados» salen del informe de lectura del repo del 2026-12-04; confirma los números de línea antes de tocar.

```
Usa asdd. Feature: preparar Social Hub para varias redes antes de añadir TikTok y YouTube. En esta fase NO se añade ninguna red nueva. Solo se separa lo que hoy asume que todo es Meta, sin cambiar el comportamiento de Facebook ni Instagram.

## Hechos ya verificados en este repo (úsalos, y confirma los números de línea antes de tocar)
- SocialAccount.network es String @db.VarChar(32) en prisma/schema.prisma (~1900-1928), no un enum. Las restricciones a FACEBOOK | INSTAGRAM están en TypeScript y en la lógica. No hace falta migración para ampliar los valores.
- Cifrado: token-vault.ts sobre secret-box.ts (AES-256-GCM, TOKEN_ENC_KEY). accessTokenEnc guarda un solo token. El modelo tiene metaUserId.
- Riesgo: access-db.prisma.ts selecciona todas las cuentas conectadas sin filtrar por red, y server.ts (~121-140) envía sus tokens a debug_token de Meta. Con tokens de otra plataforma eso mandaría credenciales a Meta.
- metrics-collector.ts selecciona todas las redes y solo procesa Facebook e Instagram.
- Los reintentos actuales son 3 intentos con esperas de 5 y 30 minutos; un resultado incierto no se reintenta. Los límites actuales son controles locales y errores de Meta, no un gestor de cuotas.
- Hay Meta cableado en: rules/format.ts, SocialAccounts.tsx, SocialAccountPicker.tsx, NetworkIcon.tsx (cualquier red que no sea Instagram se pinta como Facebook), el compositor, los estados, la reconexión (apunta a Meta), reportes y PDF, y los callbacks de borrado (solo Meta).
- metrics-report.ts suma entre redes y calcula interacción.

## Tareas
1. Tipo de red: definir un único tipo/lista de redes en TypeScript (FACEBOOK, INSTAGRAM, y TIKTOK y YOUTUBE declaradas pero sin activar) y reemplazar las uniones sueltas. Una red no activada no debe poder conectarse, ni programarse, ni aparecer como opción en la UI.
2. Despacho por red: interfaz de proveedor con funciones explícitas por red para conectar, publicar, leer métricas, revisar acceso, renovar credenciales, revocar y borrar. Meta se mueve detrás de esa interfaz sin cambiar su lógica. Una red desconocida falla de forma cerrada con error claro, nunca cae en Meta por defecto.
3. Aislar los procesos que recorren cuentas: access-db.prisma.ts, server.ts, metrics-collector.ts y el cron deben filtrar por red y delegar al proveedor correcto. Ninguna credencial de una red puede llegar a la API de otra. Test que lo pruebe con una cuenta de otra red.
4. Credenciales renovables: diseñar dónde y cómo guardar de forma segura refresh token, vencimiento del access token, vencimiento del refresh y los ids propios de cada red (open_id, id de canal) sin tocar los valores de Meta. Puede ser columnas o una tabla aditiva, y tú propones cuál y por qué. SQL up y down en prisma/sql. El down debe comprobar primero si existen datos de las redes nuevas y detenerse o exigir respaldo, nunca borrarlos en silencio. No apliques la migración.
5. Renovación concurrente: dos procesos que refrescan el mismo token a la vez no deben pisarse ni perder un refresh token rotado. Diseña el bloqueo o la comparación de versión y pruébalo.
6. Cola y reintentos: revisar si estados y tiempos de procesamiento pueden ser por proveedor (TikTok procesa de forma asíncrona, YouTube sube por tramos). Mantener «resultado incierto no se reintenta automáticamente» y la idempotencia por destino.
7. Cuotas: proponer un registro de uso por proveedor (unidades o llamadas, ventana, límite) que reemplace la idea de que los límites locales de Meta sirven para todos. Solo el diseño y el esqueleto, sin lógica de YouTube ni de TikTok todavía.
8. UI genérica: NetworkIcon, SocialAccounts, SocialAccountPicker, reconexión y estados ya no deben asumir Meta. La reconexión debe llevar al flujo de la red de la cuenta.
9. Reportes: marcar de qué red viene cada cifra y dejar una regla explícita de que ciertas redes no se suman con otras ni se mezclan en métricas derivadas. Hoy no hace falta cambiar Meta, pero la estructura debe permitir separar una red.
10. Borrado: generalizar disconnect.ts a un contrato «borrar datos locales + revocar en la plataforma» por proveedor, con Meta como primera implementación.

## Reglas
- Facebook e Instagram no cambian de comportamiento. Todos los tests existentes siguen pasando, y se añaden tests de regresión de Meta antes de refactorizar.
- Sin migraciones aplicadas, sin push a main, commits locales.
- Pruebas: aislamiento entre proveedores, red desconocida, renovación concurrente, migración y su down con datos presentes, regresión de Meta.
- Revisión adversarial por tarea según rsc risk (esta fase toca tokens y borrado, así que probablemente tier alto) y verify al cierre.

## Proceso
specify y clarify primero, solo preguntas que cambien lo construido, una por una con recomendación primero. Entrégame al final un resumen de qué quedó listo para que YouTube y TikTok se enchufen sin tocar Meta.
```
