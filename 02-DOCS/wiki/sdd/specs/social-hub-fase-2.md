---
type: spec
title: Social Hub, fase 2 — carrusel, Reels, Stories y video; reintentos, renovación de acceso y vínculo con el calendario
description: QUÉ y POR QUÉ de la fase 2 del Social Hub — publicar más formatos (con borrado del video apenas termina), que el sistema reintente y vigile el acceso solo, y publicar desde una pieza del calendario.
tags: [sdd, spec, social-hub, contenido]
timestamp: 2026-12-03T00:00:00Z
topic: sdd
slug: social-hub-fase-2
status: approved
---

# Spec — Social Hub, fase 2

> Slug: `social-hub-fase-2` · Status: **approved** (la dueña lo aprobó el 2026-12-03) · Created: 2026-12-03
> Inherits: [constitution](../constitution.md) · Continúa: [fase 1](social-hub-fase-1.md) (construida; verificación manual pendiente)
> Origen: lo que la fase 1 dejó diferido (spec fase 1, líneas «Non-goals» y «decisión diferida») y tres respuestas de la dueña del 2026-12-03.

## Problem & why
La fase 1 solo publica **una imagen**. El contenido real de las marcas incluye Reels, historias, carruseles y video, que hoy se suben a mano en cada red. Además, la fase 1 depende de que una persona note y reintente lo que falla, y de que alguien se dé cuenta de que el acceso de una cuenta venció. Y las piezas del calendario de contenido (con su texto ya escrito) siguen separadas de la publicación: hay que copiar el texto a mano.

## Cost of not building it
El equipo sigue publicando video, historias y carruseles a mano, red por red, y retipeando el texto que ya está en la pieza del calendario. Un fallo transitorio de una red deja la publicación «parcial» hasta que alguien lo vea. Un acceso vencido se descubre al intentar publicar, a la hora de publicar. No rompe nada, pero cuesta tiempo diario y errores en horas críticas.

## The cheapest alternative
Seguir con la fase 1 (solo imágenes) y publicar video, historias y carruseles a mano, o pagar Metricool o Buffer. Resuelve los formatos pero no el vínculo con el calendario ni el borrado automático de archivos, y cuesta mensualidad por marca. Para lo de fiabilidad no hay alternativa barata: los reintentos y la vigilancia del acceso solo se logran automatizándolos.

## Goals
- Publicar **carrusel, Reels, Stories y video** además de la imagen, ahora o programado, en las cuentas elegidas.
- Que un **video no ocupe espacio**: se borra de R2 apenas todas las cuentas terminaron (publicadas o fallo definitivo).
- Que lo que falle por causas pasajeras se **reintente solo**, con espera creciente, sin intervención.
- Detectar el **acceso vencido o revocado** de una cuenta antes de que falle una publicación y avisar.
- Que un archivo olvidado en el almacenamiento no se acumule: **reconciliación diaria** contra la base.
- **Publicar en redes desde una pieza del calendario** de contenido, con su texto ya cargado.

## Non-goals / out of scope
- Otras redes (TikTok, LinkedIn, YouTube, Google Business): fases 4 y 5.
- Métricas y reportes de rendimiento: fase 3.
- Editar o recortar video o imágenes dentro del CRM; subtítulos automáticos; generar texto con IA.
- Un límite de tamaño o duración propio para el video (la dueña dijo que no importa): solo se aplican los de Meta y el tope operativo de 8 GB de la fase 1.
- Reintentar automáticamente un envío de **resultado incierto** (podría duplicar la publicación): sigue siendo manual con confirmación.
- La aprobación de la app por Meta (revisión de la app): es un trámite de la dueña.

## Users & context
El mismo equipo de la agencia de la fase 1 (módulo Contenido). Hoy publican a mano lo que no es una imagen. Además, el equipo que planea piezas en el calendario de contenido.

## What the user can do
- Una persona con acceso al módulo Contenido puede publicar un **carrusel** (varias imágenes), un **Reel**, una **historia** (imagen o video) o un **video**, ahora o programado, en las cuentas elegidas.
- Desde una **pieza del calendario**, la misma persona puede pulsar «Publicar en redes»: se abre la ventana de publicación con el texto de la pieza ya cargado.
- Cualquier miembro ve las cuentas que piden reconectar, y quien puede conectar cuentas las reconecta.
- El sistema, sin que nadie haga nada, reintenta lo que falló por causas pasajeras y revisa a diario el acceso de cada cuenta y el almacenamiento.

## What result they get
- La ventana «Nueva publicación» acepta imágenes, varias imágenes (carrusel) o un video, y deja elegir «Publicación», «Reel» o «Historia». *Referencia visual: boceto por aprobar antes de construir (la dueña lo aprueba), como en la fase 1.*
- Un video publicado aparece en el calendario como «Procesando» mientras la red lo procesa, y luego como «Publicada» con el enlace, o «Falló» con el motivo.
- Una pieza del calendario muestra el botón «Publicar en redes»; cuando la publicación queda completa, la pieza pasa a «subido» con la fecha y los enlaces.
- Una cuenta con acceso vencido se ve «Reconectar» con un aviso visible y una notificación; no hace falta intentar publicar para enterarse.

## What it must respect
- Todo lo de la fase 1: tokens cifrados que nunca llegan al navegador, aislamiento entre organizaciones, auditoría sin tokens, borrado en cascada, tope operativo de 8 GB y costo objetivo $0.
- El calendario de contenido, sus recordatorios y el enlace público de los clientes **no cambian** de comportamiento (spec `mcp-contenido-clientes`); solo gana el botón y el estado de la pieza.
- El video se sube directo al almacenamiento con URL firmada (Vercel limita el cuerpo de una petición); ningún archivo pasa por el servidor.
- Publicar video no puede esperar dentro de una sola petición (límite de 60 s en Vercel): el procesamiento se resuelve entre llamadas del reloj externo de 5 minutos que ya existe.
- Las claves de Meta y R2 **aún no existen** en el entorno de la dueña: se construye y prueba con simulaciones, y la prueba con cuentas reales queda como verificación manual pendiente (igual que en la fase 1).
- Constitución: input validado, cambios en rutas públicas o permisos con revisión humana, migraciones como SQL sin aplicar sin el OK de la dueña.

## How it proves it
- Pruebas automáticas, con Meta y R2 simulados, de cada regla: formatos aceptados por red, carrusel de 2 a 10, estados del video, borrado apenas terminan todas las cuentas, espera creciente de los reintentos, no reintentar lo incierto, detección de acceso vencido, reconciliación de huérfanos, y la transición de la pieza del calendario.
- Un mutante por regla crítica (borrado del video, no duplicar, no reintentar lo incierto) que debe fallar las pruebas.
- Verificación manual registrada, en cuentas de prueba reales: publicar un carrusel, un Reel, una historia y un video; comprobar en el bucket que el video **existe mientras procesa y ya no existe al terminar**.
- Evidencia en el archivo de verificación de la fase 2: salida de las pruebas, capturas y el estado del bucket antes y después.

## Behaviour
- **Formatos:** imagen (como en la fase 1), **carrusel** (de 2 a 10 imágenes), **Reel** (video), **historia** (imagen o video) y **video** de feed. Cada red acepta lo suyo; si entre las cuentas elegidas una no admite el formato, se avisa antes de subir y se puede publicar en las demás.
- **Video, ciclo de vida:** se sube directo al almacenamiento → se registra → cada cuenta lo envía a su red → la red lo **procesa** (puede tardar minutos) → el reloj externo revisa su estado cada 5 minutos → al terminar se publica y se anota el enlace. Mientras procesa, la publicación está «Procesando» y su archivo se conserva (la red lo necesita).
- **Borrado del video:** apenas **todas** las cuentas terminan (publicadas o con fallo definitivo) el video se borra del almacenamiento y el espacio vuelve a quedar libre; igual que las imágenes, no se retiene más tiempo. Si una cuenta puede reintentar, se conserva hasta que termine.
- **Reintento automático:** un envío que falló por una causa pasajera se vuelve a intentar solo, hasta 3 intentos en total y con espera creciente entre ellos. Un resultado **incierto** nunca se reintenta solo. Al agotar los intentos queda «Falló» con el motivo y se avisa.
- **Acceso de las cuentas:** una vez al día se revisa el acceso de cada cuenta; si venció o fue revocado, pasa a «Reconectar», se crea una notificación y se envía un correo; no se repite el aviso mientras siga igual. Si la red permite renovar el acceso sin intervención, se renueva antes de que venza.
- **Reconciliación del almacenamiento:** una vez al día se compara lo que hay en el almacenamiento con lo que la base cree que existe; los archivos sin dueño de más de 24 horas se borran, y el espacio usado se corrige. Todo lo borrado queda en auditoría.
- **Publicar desde el calendario:** el botón «Publicar en redes» abre la ventana con el texto de la pieza; la publicación queda vinculada a la pieza. Cuando la publicación queda completa, la pieza pasa a «subido». Una publicación parcial o fallida deja la pieza como estaba y lo muestra.
- **Historias:** no se rechazan de antemano por tipo de cuenta (la documentación de Meta no dice cuáles pueden); se envían y, si Meta las rechaza, se muestra su motivo en lenguaje claro y no se publica. *(Decisión de la dueña, 2026-12-03.)*
- **Edge cases:** video que la red rechaza → «Falló» con el motivo y el archivo se borra; carrusel con una imagen que no cumple → se rechaza antes de subir señalando cuál; acceso vencido a mitad de un video procesando → falla con motivo y pide reconectar; dos llamadas simultáneas del reloj → cada cuenta recibe una sola publicación.
- **Error paths:** el motivo se dice en lenguaje claro y nunca incluye tokens; los errores de configuración dicen qué falta y cómo arreglarlo, con el botón de explicación con IA de la fase 1.

## Acceptance criteria
- Given 2 a 10 imágenes válidas y cuentas elegidas, When se publica como carrusel, Then cada cuenta recibe un solo carrusel con las imágenes en el orden elegido y el CRM muestra el enlace.
- Given 1 imagen o 11 imágenes elegidas como carrusel, When se intenta publicar, Then se rechaza antes de subir con el motivo.
- Given un video válido y una cuenta de Instagram, When se publica como Reel, Then queda «Procesando» y, cuando la red termina, «Publicada» con el enlace.
- Given un video que se está procesando, When se mira el almacenamiento, Then el archivo existe; When todas las cuentas terminaron, Then el archivo ya no existe y el espacio usado bajó en su peso.
- Given un video publicado en una cuenta y fallado de forma definitiva en otra, When la última cuenta termina, Then el video se borra.
- Given un video con una cuenta que aún puede reintentar, When se revisa, Then el video NO se borra.
- Given una historia, When Meta rechaza la cuenta elegida, Then se muestra el motivo en lenguaje claro y no se publica.
- Given un envío fallado por una causa pasajera, When pasa la espera, Then se reintenta solo; y al tercer intento fallido queda «Falló» con el motivo y hay un aviso.
- Given un envío de resultado incierto, When pasa el tiempo, Then NO se reintenta solo.
- Given el reloj externo llamando dos veces a la vez, When hay un video listo, Then cada cuenta recibe una sola publicación.
- Given una cuenta cuyo acceso venció, When corre la revisión diaria, Then la cuenta pasa a «Reconectar», hay una notificación y un correo, y una segunda revisión no repite el aviso.
- Given un archivo en el almacenamiento sin registro en la base y de más de 24 horas, When corre la reconciliación, Then se borra, el espacio usado se corrige y queda auditado; un archivo de una publicación vigente NO se borra.
- Given una pieza del calendario con texto, When se pulsa «Publicar en redes», Then la ventana abre con ese texto y la publicación queda vinculada a la pieza.
- Given esa pieza con una publicación completa, When termina, Then la pieza pasa a «subido»; Given una publicación parcial, Then la pieza no cambia y se ve el estado.
- Given un visitante o un usuario sin módulo Contenido, When pide cualquier dato nuevo de esta fase, Then se le deniega.

## Points to clarify
- **pregunta abierta** — Límites oficiales de Meta para video (tamaño, duración, formato), carrusel (máximo de elementos), historias y Reels: las fuentes de terceros se contradicen. *Se resuelve en el plan, leyendo la documentación oficial; no cambia el contrato salvo el número del carrusel.*
- **pregunta abierta** — ¿Se puede renovar el acceso de una cuenta sin que la persona vuelva a autorizar, o solo detectar el vencimiento? Depende del tipo de token que Meta entregue. *Se resuelve en el plan; el contrato ya cubre ambos casos.*
- **suposición tomada** — Reintentos: 3 intentos en total con esperas crecientes (aprox. 5 min, 30 min y 2 h). *Base:* el reloj es cada 5 minutos y la ventana de la fase 1 es de 7 días. *Riesgo:* si prefieres más intentos o más espera, cambia un número.
- **suposición tomada** — El video se borra apenas todas las cuentas terminan, igual que las imágenes. *Base:* tu respuesta «que después de subir un video se borre de R2 para que no ocupe espacio» y la regla de la fase 1. *Riesgo:* si Meta aún necesitara el archivo después de «terminar», se vería como fallo.
- **suposición tomada** — La pieza del calendario pasa a «subido» solo cuando la publicación queda completa. *Base:* una publicación parcial aún requiere acción. *Riesgo:* si prefieres que pase con la primera cuenta publicada, es un cambio de una regla.
- **suposición tomada** — Las historias no se rechazan de antemano; manda lo que responda Meta. *Base:* la documentación oficial no dice qué cuentas pueden publicarlas; decisión de la dueña el 2026-12-03. *Riesgo:* una cuenta no admitida falla al enviar en vez de antes de subir.
- **suposición tomada** — Carrusel de 2 a 10 imágenes. *Base:* decisión de la dueña el 2026-12-03 (Instagram admite hasta 20, Facebook no lo dice). *Riesgo:* subirlo a 20 es cambiar una constante.
- **suposición tomada** — Un video «Procesando» se da por fallado a los 30 minutos. *Base:* decisión de la dueña el 2026-12-03; Meta recomienda consultar máximo 5 min y los contenedores caducan a las 24 h. *Riesgo:* un video muy pesado podría tardar más.
- **suposición tomada** — La fase 2 se construye y prueba sin las claves de Meta (que aún no existen); su verificación real queda pendiente. R2 ya existe: el 2026-12-03 se comprobó subir, consultar, borrar y CORS contra el bucket real. *Base:* lo dijiste el 2026-12-03 y es el mismo método de la fase 1. *Riesgo:* defectos que solo aparecen con Meta real se descubren después.
- **suposición tomada** — La limpieza de archivos huérfanos vive solo en el CRM (reconciliación diaria); no se configura regla de ciclo de vida en Cloudflare. *Base:* decisión de la dueña el 2026-12-03 («solo en el CRM»). *Riesgo:* si el cron diario falla, los huérfanos se acumulan hasta que vuelva a correr.
- **decisión diferida** — Métricas de rendimiento y reportes: fase 3.
- **decisión diferida** — La revisión de la app por Meta, que es un trámite de la dueña, no una tarea de código.
- **área no formulable** — Video y Reels de **Facebook** (Facebook los trata distinto a Instagram): sospecho que entran en esta fase y todavía no sé cuántas reglas propias traen.

## Revisions
- 2026-12-03 — Borrador inicial a partir de las respuestas de la dueña: el límite de tamaño del video no importa (solo se borra de R2 al terminar) y el botón «Publicar en redes» en el calendario se confirma. **Objeción planteada y anulada por la dueña:** el video choca con el tope de 8 GB y obliga a un esquema asíncrono por el límite de 60 s de Vercel; se acepta, y por eso el video se borra apenas termina y se procesa entre llamadas del reloj externo.

## Clarifications
- 2026-12-03 — «Aprobado lo de Meta» → era su revisión humana del código (cron y rutas públicas), no la aprobación de Meta; la app sigue en modo desarrollo y faltan las claves de Meta y R2. *Efecto:* la fase 2 se construye con simulaciones y su verificación real queda pendiente.
- 2026-12-03 — ¿Límite de video? → no importa; lo que importa es que se borre de R2 al terminar. *Efecto:* no hay límite propio; se aplican solo los de Meta y el tope de 8 GB.
- 2026-12-03 — ¿Botón en el calendario? → sí. *Efecto:* «Publicar en redes» en cada pieza.
