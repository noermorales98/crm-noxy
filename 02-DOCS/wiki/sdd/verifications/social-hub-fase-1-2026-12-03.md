---
type: verification
title: Verification — social-hub-fase-1 — 2026-12-03
description: Qué está probado por máquina y qué falta comprobar a mano (Meta, R2) para dar por buena la fase 1 del Social Hub.
tags: [sdd, verification, social-hub]
timestamp: 2026-12-03T00:00:00Z
topic: sdd
slug: social-hub-fase-1
status: parcial — la parte automática pasa; la parte manual está PENDIENTE (necesita la app de Meta y el bucket de R2)
---

# Verification — social-hub-fase-1 — 2026-12-03

Este archivo separa dos cosas que no deben mezclarse: **lo que una máquina ya probó** y **lo que solo una persona puede comprobar** con cuentas reales. Nada de la sección B se da por hecho hasta que tenga su evidencia.

## A. Evidencia automática (hecha)

Todo el código de servicios y reglas tiene pruebas con dependencias simuladas (Meta, R2 y base de datos son falsos). Eso prueba la lógica, no la conexión con los servicios reales.

| Criterio | Qué lo prueba | Archivo |
| --- | --- | --- |
| AC1, AC2 páginas legales | contenido y enlaces | `legal-content.test.ts` (6) |
| AC3 conectar sin exponer tokens | cifrado, ninguna respuesta lleva el token | `connect.test.ts` (15), `token-vault.test.ts` (9), `access.test.ts` |
| AC4 cancelar en Meta | no crea cuenta | `connect.test.ts`, `oauth-state.test.ts` (12) |
| AC5, AC6 desconectar solo admin / borra todo | rol, borrado en cascada | `disconnect.test.ts` (12), `ui-rules.test.ts` |
| AC7 imagen rechazada antes de subir | reglas por red | `rules/image.test.ts` (10), `media-service.test.ts` (27) |
| AC8–AC11 publicar, parcial, reintento, borrado | publicador y retención | `publisher.test.ts` (39), `rules/retention.test.ts` (10) |
| AC12 subida abandonada | limpieza perezosa | `media-service.test.ts`, `rules/retention.test.ts` |
| AC13, AC14 tope de 8 GB y avisos 70/85/95 % | cuota | `rules/quota.test.ts` (7), `quota-service.test.ts` (19) |
| AC15 descartar | descarte | `media-service.test.ts` |
| AC16–AC18 avisos de Meta, firma inválida | firma HMAC y servicio | `meta-signed-request.test.ts` (8), `meta-callbacks.test.ts` (10) |
| AC19 acceso revocado | reconectar | `publisher.test.ts` |
| AC20 purga al borrar un cliente | purga | `purge.test.ts` (8) |
| AC21 auditoría sin tokens | `scrub` | `disconnect.test.ts` |
| AC22 acceso denegado | contrato de rutas | `access.test.ts` (11) |
| AC23 doble clic | reclamo atómico por cuenta | `publisher.test.ts` |
| AC24–AC27 programar, cron, límites, cancelar | planificador, cron, publicador | `scheduler.test.ts` (11), `cron-auth.test.ts` (4), `cron-handler.test.ts` (4), `publisher.test.ts` |

Además: la atomicidad de los reclamos (`claim`/`reopen`) se comprobó una vez contra MySQL real en una transacción revertida (ver T025 en el progreso). No hay pruebas automáticas de la capa Prisma.

**No probado por máquina:** la pantalla en navegador (T019: 375 px, teclado, foco) y todo lo que toca Meta y R2 de verdad.

## B. Comprobación manual (PENDIENTE)

Requisitos: pasos 1 a 4 de `02-DOCS/wiki/ftd/social-hub-setup.md` hechos, una cuenta de Instagram profesional vinculada a una Página de Facebook, ambas con rol en la app de Meta, y el despliegue hecho (el cron y las rutas no existen en producción hasta desplegar).

Anota resultado y evidencia en cada fila. Una fila sin evidencia no cuenta.

| # | Paso | Resultado esperado | AC | Evidencia (captura / texto) | Resultado |
| --- | --- | --- | --- | --- | --- |
| 1 | Abrir `/privacidad`, `/terminos`, `/eliminacion-de-datos` sin sesión | Las tres cargan en español con fecha | AC1, AC2 | | ☐ |
| 2 | Conectar Instagram y Facebook a un cliente | Ambas «Conectadas»; en la pestaña Red del navegador ninguna respuesta contiene un token | AC3 | | ☐ |
| 3 | Cancelar la autorización en Meta | Vuelve con mensaje claro y no hay cuenta nueva | AC4 | | ☐ |
| 4 | Con un usuario no administrador, abrir el menú de la cuenta | No aparece «Desconectar y borrar datos» | AC5 | | ☐ |
| 5 | Elegir un PNG y una imagen 9:16 con una cuenta de Instagram | Se rechaza antes de subir, con el motivo; el bucket no cambia | AC7 | | ☐ |
| 6 | Subir un JPEG válido (<8 MB, 4:5 a 1,91:1) y «Publicar ahora» en ambas | Aparece en Instagram y Facebook; el CRM muestra «Publicada» con enlaces | AC8 | | ☐ |
| 7 | Mirar el bucket **antes** de publicar y **después** | Antes: existe `social/<org>/<cliente>/<id>.jpg`. Después de publicar en todas: ya no existe, y el espacio usado baja | AC11 | | ☐ |
| 8 | Forzar un fallo en una red (p. ej. quitar el permiso de Facebook) y publicar | «Parcial»; Instagram con su enlace, Facebook con su error; el archivo sigue en el bucket | AC9 | | ☐ |
| 9 | Restaurar el permiso y «Reintentar» solo Facebook | «Publicada»; el archivo se borra | AC10 | | ☐ |
| 10 | Programar a ~10 min con fecha y hora de Cancún | «Programada» en el calendario ese día; no sale antes | AC24 | | ☐ |
| 11 | Esperar la hora con el cron activo | Sale sola, una vez por cuenta | AC25 | | ☐ |
| 12 | `curl` al cron sin cabecera y con ella | 401 y 200 | AC25 | | ☐ |
| 13 | Intentar programar una fecha pasada y otra a 61 días | Se rechazan con el motivo | AC26 | | ☐ |
| 14 | Programar otra y cancelarla antes de la hora | No sale; el archivo se borra; el espacio baja | AC27 | | ☐ |
| 15 | Doble clic rápido en «Publicar ahora» | Una sola publicación por cuenta | AC23 | | ☐ |
| 16 | Revocar el acceso de la app desde Facebook y publicar | No publica; la cuenta pide reconectar | AC19 | | ☐ |
| 17 | Como administrador, «Desconectar y borrar datos» | La cuenta desaparece; sin objetos en el bucket | AC6 | | ☐ |
| 18 | Borrar un cliente de contenido con archivos | Los archivos desaparecen del bucket; hay registro de auditoría | AC20, AC21 | | ☐ |
| 19 | Solicitud firmada de ejemplo a `data-deletion` (ver C) | Respuesta con `code` y `url`; la página muestra el estado | AC16 | | ☐ |
| 20 | La misma con la firma alterada | Rechazada; no se borra nada | AC17 | | ☐ |
| 21 | Aviso de desautorización firmado (misma técnica) | Cuentas de ese usuario «desconectadas» | AC18 | | ☐ |
| 22 | Llenar el espacio o simularlo con `R2_MAX_BYTES` pequeño y subir | La subida se bloquea y la pantalla muestra espacio libre y qué publicaciones retienen archivos | AC13 | | ☐ |
| 23 | Cruzar el 70 % | Una notificación y un correo; no se repiten sin cruzar otro umbral | AC14 | | ☐ |
| 24 | Ver la pantalla a 375 px y con solo teclado | Sin scroll horizontal; todo alcanzable con foco visible | norma 21, 22 | | ☐ |

## C. Solicitud firmada de ejemplo (para los pasos 19–21)

Usa un id de usuario de Meta **inexistente** para no borrar nada real. Con `META_APP_SECRET` en el entorno:

```bash
node -e '
const c=require("crypto");
const b=(x)=>Buffer.from(x).toString("base64url");
const payload=b(JSON.stringify({algorithm:"HMAC-SHA256",user_id:"prueba-inexistente-123",issued_at:Math.floor(Date.now()/1000)}));
const sig=c.createHmac("sha256",process.env.META_APP_SECRET).update(payload).digest("base64url");
console.log(`${sig}.${payload}`);
' > /tmp/sr.txt

curl -i -X POST https://www.noxthy.co/api/public/social/meta/data-deletion \
  --data-urlencode "signed_request=$(cat /tmp/sr.txt)"
```

Esperado: 200 con `{"url":".../eliminacion-de-datos?code=…","confirmation_code":"…"}`. Para el paso 20, cambia un carácter de la firma (la parte antes del punto): debe responder error y no crear nada. Borra `/tmp/sr.txt` al terminar.

## D. Veredicto

**Parcial.** La lógica está probada por máquina. La fase 1 no se da por verificada hasta que la sección B tenga todas sus filas con evidencia.
