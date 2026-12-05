---
type: spec
title: Social Hub, fase 0 multi-red — aislamiento y seguridad antes de añadir otras redes
description: QUÉ y POR QUÉ de la fase 0 — que ninguna credencial de una red llegue a la API de otra, que una red desconocida falle cerrada y que la interfaz deje de asumir Meta. Sin activar TikTok ni YouTube.
tags: [sdd, spec, social-hub, multi-red, seguridad]
timestamp: 2026-12-04T00:00:00Z
topic: sdd
slug: social-multired-fase-0
status: approved
---

# Spec — Social Hub, fase 0 multi-red

> Slug: `social-multired-fase-0` · Status: **approved** (la dueña lo aprobó el 2026-12-04, en modo manual) · Created: 2026-12-04
> Inherits: [constitution](../constitution.md) · Continúa: [fase 2](social-hub-fase-2.md) y [métricas Meta](contenido-metricas-meta.md)
> Origen: prompt `02-DOCS/wiki/prompts/social-multired-fase-0.md` y el informe de lectura del repo del 2026-12-04. Los hechos citados se comprobaron en el código ese mismo día.

## Problem & why
El Social Hub se construyó para Meta y varias partes lo dan por hecho. La revisión diaria del acceso toma **todas** las cuentas conectadas y manda cada token a Meta. La interfaz pinta como Facebook cualquier red que no sea Instagram. Los límites y reglas de formato usan valores de Meta cuando no reconocen la red. Hoy no hay cuentas de otra red, así que nada falla. Pero el día que se guarde la primera cuenta de YouTube o TikTok, su token viajaría a Meta y la pantalla la mostraría con el icono de Facebook. La fase 0 cierra eso **antes** de que exista esa cuenta.

## Cost of not building it
Cuando llegue la primera cuenta de otra red, un token de otra empresa se enviaría a Meta en la revisión diaria, sin que nadie lo note. Además, esa cuenta aparecería con icono y reglas de Facebook. El daño se vería después, en producción, con credenciales ya expuestas. Hoy el costo es cero porque no hay cuentas de otras redes: el costo existe solo si se salta este paso y se añade otra red.

## The cheapest alternative
Filtrar por red en la revisión de acceso (una línea) y arreglarlo todo lo demás cuando llegue YouTube. Cierra la fuga, pero deja el resto de los procesos (métricas, cron) y la interfaz asumiendo Meta, y no deja ninguna prueba que impida volver a mezclar redes. Es la opción «mínima» que se ofreció y se descartó: la dueña eligió el alcance de aislamiento y seguridad, que incluye ese filtro más el resto del aislamiento.

## Goals
- Ninguna credencial de una red se envía a la API de otra red, en ningún proceso que recorra cuentas.
- Una red que el sistema no conoce o no tiene activada **falla cerrada**: se rechaza con un mensaje claro y nunca recibe valores de Meta por defecto.
- Existe una lista única de redes, con TikTok y YouTube declaradas pero apagadas.
- La interfaz (icono, reconexión, avisos) se comporta según la red de cada cuenta y no asume Meta.
- Facebook e Instagram se ven y se comportan exactamente igual que hoy, probado con pruebas de regresión.

## Non-goals / out of scope
- Activar o conectar TikTok o YouTube. No aparecen como opción en ninguna pantalla.
- Interfaz común de proveedor con Meta detrás, almacén de credenciales renovables (refresh token, vencimientos, ids propios de cada red), renovación concurrente de tokens y registro de cuotas por proveedor. Se difieren a la fase de YouTube, cuando haya requisitos reales.
- Contrato de borrado y revocación por proveedor, y la separación de reportes por red (hoy `metrics-report` suma las redes; no cambia ninguna cifra de Meta).
- Cualquier migración de base de datos. Esta fase no cambia el esquema. Si algo lo exigiera, se para y se pregunta.
- Cambiar el cifrado de tokens, el flujo OAuth de Meta, la cola de publicación o los reintentos.
- Avisos, banderas o pantallas de «próximamente» para redes nuevas.

## Users & context
El equipo de la agencia, que usa el Social Hub desde el CRM (los clientes no entran). El contexto: hay planes de añadir YouTube y TikTok, y esta fase deja el terreno seguro. Ninguna persona del equipo debería notar cambios.

## What the user can do
Nada nuevo. Lo que ya hacen con Facebook e Instagram (conectar, publicar, programar, medir, reconectar, desconectar) funciona igual. La diferencia es de seguridad: lo que antes asumía Meta ahora pregunta por la red de la cuenta.

## What result they get
- **Para el equipo:** pantallas idénticas a las de hoy para Facebook e Instagram. Referencia: el aspecto actual del Social Hub en el entorno de producción (iconos de cada red, lista de cuentas, botón de reconectar, estados). *Aprobada por la dueña el 2026-12-04.*
- **Para el sistema:** con una cuenta de prueba de una red distinta de Meta, la revisión diaria no hace ninguna llamada a Meta con su token, y el resultado es una omisión registrada, no un error ni una marca de «reconectar». Referencia verificable: la prueba automática que lo comprueba y su salida.

## What it must respect
- Facebook e Instagram **no cambian** de comportamiento. Todas las pruebas existentes siguen en verde; la línea base actual es 1337 pruebas / 0 fallos, y `tsc` y `eslint` no suben de su línea base (constitución #5, #7, #8).
- El token sigue cifrado con la clave `TOKEN_ENC_KEY`, separada de `AUTH_SECRET` (decisión 2026-12-02, T006). No se toca el cifrado.
- Todo se acota por organización (constitución #11) y ninguna lista trae registros sin límite (#23).
- Una configuración o red que falta **falla cerrada**, no se completa con valores por defecto (decisión 2026-12-02 del cron: «fallar cerrado»).
- Los textos visibles en español y las pantallas a 375 px sin scroll horizontal (constitución #13, #22).
- Sin migraciones aplicadas por esta fase; commits locales, y el push a `main` despliega (constitución #15).
- Los mensajes de error no filtran tokens ni detalles internos (constitución #12).

## How it proves it
- **Pruebas automáticas** (`npm test`) con una cuenta simulada de otra red: la revisión de acceso no envía su token a Meta; las métricas y el cron la omiten con registro; una red no declarada o apagada es rechazada y no recibe límites ni reglas de Meta.
- **Pruebas de regresión de Meta** escritas **antes** de tocar el código, que pasan antes y después del cambio (mismas salidas para Facebook e Instagram).
- **Comprobaciones de calidad:** `npm test` sin rojos, `tsc` y `eslint` sin pasar de su línea base, `npm run build` sin errores.
- **Verificación manual en pantalla** (guardada en `02-DOCS/wiki/sdd/verifications/`): capturas del Social Hub con Facebook e Instagram, antes y después, que la dueña compara.
- Evidencia que queda: la salida de las pruebas, las capturas y el registro de verify. «Lo probé» no cuenta.

## Behaviour
- **Camino principal:** cada proceso que recorre cuentas (revisión de acceso, métricas, cron) trabaja solo con las redes que sabe atender y entrega cada cuenta a lo que corresponde a su red. Para Facebook e Instagram el resultado es el mismo de hoy.
- **Lotes:** las cuentas de redes no atendidas no entran a los lotes de revisión de acceso ni de métricas, de modo que nunca desplazan a las de Meta aunque haya muchas. Su omisión queda registrada **una sola vez por cuenta** mientras su situación no cambie, no en cada pasada.
- **Publicar y borrar en redes:** un destino cuya cuenta es de una red no atendida no se envía nunca al proveedor de Meta. Un destino ya programado así pasa a fallido con un mensaje claro y **sin reintentos automáticos**. Al borrar una publicación, ese destino se trata como no borrable en la red y no se llama a Meta con su token.
- **Red desconocida o apagada** (en una cuenta, un destino de publicación o un dato de entrada): se omite o se rechaza con un mensaje claro en español, queda registrada, y no se usan valores de Meta por defecto (límite de texto, reglas de formato, reconexión).
- **Interfaz:** una cuenta de una red que el sistema no atiende (apagada o desconocida) **se ve** en la lista de cuentas del cliente, con icono neutro y el aviso «Red no disponible», y se puede desconectar. **No se puede elegir** para publicar ni para programar. El botón de reconectar solo se ofrece a las redes que tienen flujo de reconexión. Facebook e Instagram conservan sus iconos y colores.
- **Lista de redes:** una sola fuente. Declarar una red nueva no la enciende; encenderla es un paso aparte que hará la fase de cada red.
- **Casos borde:** cuenta con red vacía o con mayúsculas distintas; un lote de cuentas mezcladas (Meta y otra): se procesan las de Meta y se omiten las demás sin afectar el resto del lote.
- **Errores:** un fallo con una cuenta no detiene el lote; no se revela el token ni el detalle del proveedor.

## Acceptance criteria
- Given una cuenta conectada de una red distinta de Facebook e Instagram, When corre la revisión diaria de acceso, Then no se hace ninguna llamada a Meta con su token, la cuenta no cambia de estado y queda un registro de que se omitió en la auditoría del Social Hub, visible para el equipo.
- Given un lote con cuentas de Facebook, de Instagram y de otra red, When corren la revisión de acceso y la recolección de métricas, Then las de Meta se procesan igual que antes y la de otra red se omite sin afectar al resto.
- Given cientos de cuentas de una red no atendida y unas pocas de Meta, When corre la revisión diaria de acceso, Then todas las de Meta entran al lote y se revisan, sin que las otras ocupen su lugar.
- Given una cuenta de una red no atendida que se omite en varias pasadas seguidas, When se consulta la auditoría del Social Hub, Then hay una sola entrada de omisión para esa cuenta, no una por pasada.
- Given un destino de publicación (programado, en curso o ya publicado) cuya cuenta es de una red no atendida, When corre el cron de publicar o se borra la publicación en las redes, Then no se hace ninguna llamada a Meta con ese token; el destino programado pasa a fallido con un mensaje en español y sin reintentos.
- Given una cuenta de una red no atendida, When el equipo abre la lista de cuentas del cliente, Then la ve con icono neutro y el aviso «Red no disponible», puede desconectarla, y no aparece entre las cuentas elegibles del compositor.
- Given el cambio listo para desplegar, When se consulta la base de producción de solo lectura, Then se confirma que no hay cuentas de ninguna red distinta de Facebook e Instagram.
- Given una red no declarada o apagada, When se intenta publicar, programar, validar formato o calcular el límite de texto, Then se rechaza con un mensaje claro en español y no se aplica ningún valor de Meta.
- Given cuentas de Facebook e Instagram, When se abre el Social Hub, Then los iconos, la lista de cuentas, los estados y el botón de reconectar se ven y funcionan igual que en la referencia aprobada.
- Given una cuenta cuya red no tiene flujo de reconexión, When se muestra su estado, Then no se ofrece el botón de reconectar de Meta y se muestra un icono neutro.
- Given las pruebas de regresión de Meta escritas antes del cambio, When se corren después de él, Then pasan sin modificarlas.
- Given el cambio terminado, When se corren `npm test`, `tsc`, `eslint` y `npm run build`, Then no hay pruebas en rojo ni errores por encima de la línea base.
- Given el diff completo, When se revisa, Then no contiene migraciones ni cambios de esquema.

## Points to clarify
- **suposición tomada** — (validada por la dueña el 2026-12-04) hoy no hay cuentas de otra red en producción. *Base:* la conexión solo sabe conectar Meta (`connect.ts`). *Riesgo:* si hubiera alguna, el filtro la dejaría sin revisión de acceso; hay que comprobarlo en la base antes de desplegar.
- **suposición tomada** — (validada por la dueña el 2026-12-04) una cuenta de red desconocida se omite y se registra, no se marca como «reconectar». *Base:* marcarla actuaría sobre una cuenta que no se sabe leer y generaría avisos falsos. *Riesgo:* quizá la dueña prefiere verla marcada para notarla.
- **suposición tomada** — (decidida por la dueña el 2026-12-04) lo omitido se registra en la auditoría existente (`SocialAuditLog`) para que el equipo lo vea, no solo en logs. *Base:* respuesta directa de la dueña. *Riesgo:* ya resuelto en clarify: una sola entrada por cuenta mientras su situación no cambie.
- **suposición tomada** — las cuentas de redes no atendidas se excluyen al elegir el lote, no se saltan dentro del bucle. *Base:* hoy la revisión de acceso ordena por última revisión y toma un número fijo; una cuenta que nunca se marca revisada se quedaría siempre al frente y desplazaría a las de Meta. *Riesgo:* si se omitiera dentro del bucle, el lote se llenaría de cuentas inertes.
- **suposición tomada** — un destino programado cuya cuenta es de una red no atendida pasa a fallido, sin reintentos. *Base:* reintentar 3 veces con esperas de 5 y 30 minutos no puede tener éxito y solo gasta cuota. *Riesgo:* si la dueña prefiere dejarlo pendiente hasta encender la red, cambia el estado final.
- **decisión diferida** — interfaz común de proveedor, credenciales renovables, renovación concurrente, cuotas por proveedor, borrado por proveedor y reportes por red. Se hacen con YouTube, cuando haya requisitos reales.
- **decisión diferida** — cómo se «enciende» una red cuando llegue su fase (qué paso lo activa y quién lo decide).
- **área no formulable** — cómo se rotularán y separarán en reportes las cifras de YouTube, dado que sus políticas prohíben mezclarlas con las de otras fuentes. Depende de la política vigente que verifique esa fase.

## Revisions
- 2026-12-04 — Borrador. Se registró una objeción antes de redactar: la fuga es hoy solo latente (no hay cuentas de otra red) y diseñar la interfaz común con un solo proveedor es prematuro. La dueña eligió el alcance «aislamiento y seguridad», que acoge la parte de la objeción sobre diseñar sin segundo proveedor y mantiene lo que cierra la fuga. Las tareas de credenciales renovables, cuotas, renovación concurrente y borrado por proveedor pasan a la fase de YouTube.
- 2026-12-04 — Aprobada por la dueña, modo manual. Confirmó la referencia visual (el Social Hub actual), validó las dos suposiciones y decidió que lo omitido va a la auditoría.

## Clarifications
- 2026-12-05 · ¿Cómo se ve una cuenta de una red que el sistema no atiende? → **Visible pero no usable**: aparece en la lista con icono neutro y aviso «Red no disponible», se puede desconectar y no se puede elegir para publicar. *Por qué:* el equipo ve que existe y puede limpiarla, y nada se publica por error. *Respondió:* la dueña.
- 2026-12-05 · Hueco: el lote de revisión de acceso toma un número fijo ordenado por última revisión. → las cuentas no atendidas se **excluyen del lote**, y su omisión se registra una vez por cuenta. *Por qué:* si no, desplazan a las de Meta y llenan la auditoría. *Decidido por:* clarify, como suposición tomada.
- 2026-12-05 · Hueco: publicar y borrar en redes también mandan el token al proveedor de Meta. → entran en el alcance con su propio criterio de aceptación; un destino programado de red no atendida pasa a fallido sin reintentos. *Decidido por:* clarify, como suposición tomada.
- 2026-12-05 · Resultado de cada punto tipificado: suposición «sin cuentas de otra red hoy» → **validada** (y ahora criterio de aceptación de comprobación previa al despliegue); suposición «se omite sin marcar reconectar» → **validada**; suposición «lo omitido va a la auditoría» → **validada**, con el riesgo de volumen **resuelto**; decisión diferida (interfaz común, credenciales, concurrencia, cuotas, borrado y reportes por red) → **se deja diferida**; decisión diferida «cómo se enciende una red» → **se deja diferida**; área no formulable (rotulado de YouTube en reportes) → **se nota, sigue sin formularse**.
