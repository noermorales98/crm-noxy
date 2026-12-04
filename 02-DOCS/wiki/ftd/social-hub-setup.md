---
type: guide
title: Social Hub fase 1 — configuración manual
description: Lo que hay que preparar fuera del código (Meta, R2, Vercel) para conectar Instagram y Facebook y publicar imágenes.
tags: [social-hub, setup, meta, r2]
timestamp: 2026-12-03T00:00:00Z
topic: ftd
---

# Social Hub fase 1 — configuración manual

Cuesta $0: todo cabe en los planes gratuitos de Meta, Cloudflare R2 y Vercel. El código no puede hacer estos pasos por ti. Hazlos en este orden y marca cada uno.

## 1. App de Meta (modo desarrollo)

- [ ] En developers.facebook.com crea una app de tipo **Empresa** y añade **Facebook Login for Business** y la API de **Instagram**.
- [ ] Deja la app en **modo desarrollo**: tú y quienes agregues como probadores pueden conectar cuentas sin revisión.
- [ ] URI de redirección OAuth válida: `https://www.noxthy.co/api/social/callback/meta`.
- [ ] Páginas legales (las crea la tarea T012; comprueba que cargan antes de pegarlas en Meta): Política de privacidad `https://www.noxthy.co/privacidad`, Términos `https://www.noxthy.co/terminos`, Eliminación de datos `https://www.noxthy.co/eliminacion-de-datos`.
- [ ] URL de **desautorización** y de **solicitud de eliminación de datos**: `https://www.noxthy.co/api/public/social/meta/deauthorize` y `https://www.noxthy.co/api/public/social/meta/data-deletion`.
- [ ] Copia **App ID** y **App Secret** a las variables `META_APP_ID` y `META_APP_SECRET`.
- [ ] En Facebook Login for Business crea una configuración con **Token de acceso de usuario** (cuenta personal), no token de usuario del sistema. Guarda su identificador en `META_LOGIN_CONFIG_ID`.
- [ ] Permisos de la fase 1, y solo estos: `instagram_basic`, `instagram_content_publish`, `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`. `business_management` solo hace falta si se usa un token de usuario del sistema. (`instagram_manage_insights` se pide en la fase 3.)
- [ ] Para usar la app con clientes reales hay que pasar la **revisión de la app** de Meta. Prepara capturas de pantalla del flujo y el video de uso; en modo desarrollo la revisión no es necesaria para el equipo.
- [ ] Cada cuenta de Instagram debe ser **profesional** (Business o Creator) y estar vinculada a una Página de Facebook.

## 2. Bucket de Cloudflare R2

- [ ] Crea el bucket y conéctale el dominio público `media.noxthy.co` (Settings → Public access → Custom domain).
- [ ] Crea un token de API de R2 con permiso de lectura y escritura **solo sobre ese bucket**. Copia `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` y el nombre del bucket (`R2_BUCKET`).
- [ ] `R2_PUBLIC_BASE_URL=https://media.noxthy.co`.
- [ ] **CORS** del bucket (permite que el navegador suba directo con la URL firmada):

```json
[
  {
    "AllowedOrigins": ["https://www.noxthy.co"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type"],
    "MaxAgeSeconds": 3600
  }
]
```

- [ ] **Ciclo de vida:** regla que borre los objetos con prefijo `social/` a los **7 días**. Es la red de seguridad: la aplicación borra por su cuenta cuando todo se publica o el fallo es definitivo. Prefijo confirmado en el código: las imágenes se guardan como `social/<organización>/<cliente>/<id>.jpg|png`.
- [ ] **WAF:** que Cloudflare no bloquee al agente de Meta (`facebookexternalhit` y `Facebot`) al leer `media.noxthy.co`. Si hay reglas de bots activas, añade una excepción para ese agente; sin ella Instagram no puede descargar la imagen.
- [ ] `R2_MAX_BYTES=8589934592` (8 GB). El límite gratuito de R2 es de 10 GB: el tope de 8 GB deja margen y los avisos salen al 70, 85 y 95 %.

## 3. Variables en Vercel (Production y Preview)

| Variable | Valor |
| --- | --- |
| `TOKEN_ENC_KEY` | `openssl rand -base64 48`. **Distinta de `AUTH_SECRET`**: el cifrado se niega a funcionar si las dos son iguales. |
| `META_APP_ID`, `META_APP_SECRET` | De tu app de Meta |
| `META_LOGIN_CONFIG_ID` | ID de la configuración de Facebook Login for Business con token de usuario |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Del token de R2 |
| `R2_PUBLIC_BASE_URL`, `R2_MAX_BYTES` | `https://media.noxthy.co` y `8589934592` |
| `CRON_SECRET` | El mismo secreto que ya usan los demás crons del CRM. Sin él, el cron de Social Hub responde 503 y no publica nada |
| `NEXT_PUBLIC_BASE_URL` | `https://www.noxthy.co` |
| `CONTACT_EMAIL` | `info@noxy.digital` |

- [ ] Guarda `TOKEN_ENC_KEY` en tu gestor de contraseñas. Si la pierdes o la cambias, los tokens guardados dejan de poder leerse y hay que reconectar cada cuenta.

## 4. Cron de publicaciones programadas

Hace falta para que lo programado salga a su hora (la fase 1 incluye «Programar»). Sin él, las publicaciones programadas se quedan esperando. Paso a paso en `02-DOCS/wiki/ftd/social-hub-cron.md`: cron-job.org cada 5 minutos, `GET https://www.noxthy.co/api/cron/social-publish` con la cabecera `Authorization: Bearer <CRON_SECRET>`. La limpieza de subidas abandonadas sigue siendo perezosa (ocurre al abrir la pantalla o subir una imagen).

## 5. Qué hace la pantalla si algo falta

Si falta una variable, la pantalla no se rompe en silencio: muestra qué variables faltan, cómo ponerlas y un botón «Explicación con IA». Sin `META_APP_ID`/`META_APP_SECRET` igualmente se pueden ver cuentas ya guardadas; solo «Conectar cuenta» lo exige. Sin `R2_*` fallan la subida de imágenes y la desconexión (porque borra los archivos).

## 6. Verificación

- [ ] Conectar una cuenta de prueba aparece como «Conectada» sin mostrar ningún token.
- [ ] Subir una imagen JPEG de menos de 8 MB y publicarla ahora en Instagram y Facebook.
- [ ] Abrir `https://www.noxthy.co/privacidad`, `/terminos` y `/eliminacion-de-datos` sin iniciar sesión.
- [ ] Programar una publicación a unos 10 minutos: aparece como «Programada» en el calendario y sale sola a su hora.
- [ ] `curl -i -H "Authorization: Bearer <CRON_SECRET>" https://www.noxthy.co/api/cron/social-publish` responde 200; sin cabecera responde 401.
- [ ] Quitar `META_APP_ID` en una vista previa y pulsar «Conectar cuenta»: la pantalla dice qué variable falta.
