---
type: guide
title: Social Hub — cómo agregar el cron de publicaciones programadas
description: Paso a paso para que las publicaciones programadas salgan a su hora usando un cron externo gratuito (cron-job.org).
tags: [social-hub, cron, vercel, operaciones]
timestamp: 2026-12-03T00:00:00Z
topic: ftd
---

# Social Hub: agregar el cron de publicaciones programadas

## Para qué sirve

Cuando programas una publicación para una fecha y hora, algo tiene que «despertar» al CRM a esa hora. Vercel (plan gratuito) solo puede correr un cron **una vez al día**, así que usamos un servicio externo gratuito que llama al CRM **cada 5 minutos**. Cada llamada publica lo que ya toca; si no hay nada vencido, no hace nada.

- Coste: $0.
- Precisión: una publicación sale entre 0 y 5 minutos después de su hora.
- Seguridad: la llamada lleva un secreto; sin él, el CRM responde 401 y no toca nada.

## Qué vas a configurar

| Dónde | Qué |
| --- | --- |
| Terminal (una vez) | Generar un secreto largo |
| Vercel → Settings → Environment Variables | `CRON_SECRET` con ese secreto |
| cron-job.org | Un cron cada 5 minutos que llama a la dirección de abajo con el secreto |

Dirección que se llama (método **GET**, igual que tus otros crons):

```
https://www.noxthy.co/api/cron/social-publish
```

## Si ya usas `CRON_SECRET`

Tu CRM ya tiene otros crons (recordatorios, correos, etc.) que usan la variable `CRON_SECRET`. **Reutilízala**: si ya está en Vercel, salta los pasos 1 y 2 y usa ese mismo valor en el encabezado de cron-job.org. Una diferencia importante: los otros crons dejan pasar a cualquiera si la variable falta; el de Social Hub **responde 503 y no hace nada** si falta (nunca queda abierto).

## Paso 1. Generar el secreto

En tu terminal:

```bash
openssl rand -base64 48
```

Copia el resultado. Es una contraseña: no la pegues en el código, en un chat ni en un commit. Debe ser **distinto** de `AUTH_SECRET` y de `TOKEN_ENC_KEY` (si `CRON_SECRET` ya existe, no lo cambies).

## Paso 2. Guardarlo en Vercel

1. Vercel → tu proyecto → **Settings** → **Environment Variables**.
2. Nombre: `CRON_SECRET`. Valor: el secreto del paso 1.
3. Marca **Production** (y Preview si quieres probar ahí).
4. Guarda y haz un **redeploy** del último despliegue para que la variable exista en producción.

## Paso 3. Crear el cron en cron-job.org

1. Crea una cuenta gratuita en https://cron-job.org y entra.
2. **Create cronjob**.
3. **Title:** `Noxy · Social Hub publicar programadas`.
4. **URL:** `https://www.noxthy.co/api/cron/social-publish`
5. **Execution schedule:** *Every 5 minutes* (en «User-defined» marca todos los minutos múltiplos de 5, o elige «Every 5 minutes»).
6. Abre **Advanced**:
   - **Request method:** `GET`
   - **Headers** → añade uno:
     - Nombre: `Authorization`
     - Valor: `Bearer ` seguido de tu secreto (con un espacio después de `Bearer`). Ejemplo de forma: `Bearer AbC123...`
   - **Timeout:** 30 segundos.
   - Marca **Notify me when the execution fails** (te avisa si el CRM responde con error varias veces).
7. Guarda (**Create**). Activa el cron si aparece apagado.

## Paso 4. Probarlo

Desde tu terminal, con tu secreto real:

```bash
curl -i https://www.noxthy.co/api/cron/social-publish \
  -H "Authorization: Bearer TU_SECRETO"
```

Respuestas esperadas:

| Respuesta | Significa |
| --- | --- |
| `200` con `{"due":0,"published":0,"failed":0,"remaining":false}` | Todo bien; no había nada vencido |
| `200` con `published` mayor que 0 | Publicó lo que tocaba |
| `401` | Falta el encabezado o el secreto no coincide con `CRON_SECRET` de Vercel |
| `503` | `CRON_SECRET` no está definido en Vercel (o falta redeploy) |

Prueba completa: programa una publicación de prueba para dentro de ~10 minutos en una cuenta de prueba, espera y verifica que sale sola y que el calendario la marca como publicada. En cron-job.org, **History** muestra cada ejecución y su código de respuesta.

## Si algo falla

- **401 en cron-job.org:** el valor del encabezado debe ser exactamente `Bearer ` + el secreto de Vercel, sin comillas ni saltos de línea. Tras cambiar la variable en Vercel hay que redesplegar.
- **No sale nada a la hora:** revisa **History** en cron-job.org (¿se ejecutó?) y que la hora programada esté en el pasado respecto a ahora (la hora se interpreta en Cancún, UTC−5).
- **Una cuenta marcada «Reconectar»:** el acceso de Meta venció; reconecta la cuenta y reintenta desde el calendario.
- **Respuesta 500:** el CRM no publica el detalle; mira los registros de Vercel (Logs) de esa ruta.

## Cambiar o rotar el secreto

1. Genera uno nuevo (paso 1) y cámbialo en Vercel; redespliega.
2. Actualiza el encabezado en cron-job.org con el nuevo valor.
3. Entre un paso y otro las llamadas darán 401; es normal y no se pierde nada: la siguiente ejecución recoge lo pendiente.

## Qué hace (y qué no) en la fase 1

- Publica los posts programados cuya hora ya llegó, una sola vez por cuenta, aunque haya dos llamadas a la vez.
- **No** reintenta solo los fallos, **no** renueva tokens y **no** hace reconciliación diaria: eso es de la fase 2. Un fallo se reintenta a mano desde el calendario.
