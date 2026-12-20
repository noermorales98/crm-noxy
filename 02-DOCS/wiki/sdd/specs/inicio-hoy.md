---
type: spec
title: Spec — Inicio guía: franja «Hoy»
description: WHAT y WHY de una franja fija «Hoy» al principio de Inicio que dice qué atender y deja actuar, con las cifras clave en una franja.
tags: [sdd, spec, design, inicio]
timestamp: 2026-12-18T17:00:00Z
topic: sdd
slug: inicio-hoy
branch: inicio-hoy
status: approved
---

# Spec — Inicio guía: franja «Hoy»

> Slug: `inicio-hoy` · Status: approved (por la dueña, 2026-12-18: «Aprobada, sigue al plan») · Created: 2026-12-18
> Inherits: [constitution](../constitution.md) · `PRODUCT.md` · `DESIGN.md`
> Origen: critique de Inicio 22/40 (`.impeccable/critique/2026-12-18T16-29-03Z__app-page-tsx.md`, hallazgos F1, F2, F3, F7, F15, F18) y audit 13/20 (`.impeccable/audit/2026-12-18T16-36-17Z__app-page-tsx.md`).

## Problem & why
Inicio es la primera pantalla de cada jornada y hoy no dice qué hacer. El saludo calcula lo urgente
(«Tienes 3 piezas de contenido atrasadas por resolver»), pero es texto que no se puede tocar. Debajo
hay nueve bloques que pesan lo mismo y empiezan por cifras de dirección (cobros del mes, clientes
activos). Lo urgente (tareas vencidas, seguimientos de deals, contenido atrasado, citas de hoy) no
tiene un sitio fijo: depende de qué widgets eligió cada persona y en qué orden. El critique lo
resume: la pantalla es intercambiable con cualquier CRM y no guía.

## Cost of not building it
Cada mañana, cada persona del equipo tiene que recordar dónde mirar y navegar a mano a Tareas,
Pipeline, Contenido y Citas para saber qué le toca. Lo atrasado se descubre tarde o por aviso
externo. No hay pérdida de ingresos medible; el coste es tiempo diario y cosas que se escapan, y
un Inicio que nadie usa para decidir.

## The cheapest alternative
Convertir la frase de estado del saludo en un enlace al destino de lo más urgente (dirección B del
critique). Arregla que lo urgente no se pueda tocar, pero solo muestra una cosa a la vez, no deja
actuar y no cambia que el resto de Inicio empiece por cifras. Otra alternativa más barata aún:
reordenar los widgets por defecto (dirección C). No sirve para quien ya personalizó su Inicio, que
es el caso medido.
*Objeción registrada:* el saludo y el bloque «Agenda» de la sidebar ya dicen parte de esto; una
franja nueva que se sume a ellos sube la carga en vez de bajarla. Por eso «Hoy» **sustituye** la
línea de estado del saludo y no se añade como un bloque más (ver Behaviour).

## Goals
- Quien abre Inicio ve primero, sin desplazarse, lo que tiene que atender hoy, ordenado por urgencia.
- Desde esa lista llega a cada cosa en un toque, y puede marcar como hechas sus tareas y los
  seguimientos sin salir de Inicio.
- Las cifras clave dejan de ser tarjetas sueltas idénticas y pasan a una sola franja dividida.
- Inicio sigue siendo personalizable debajo de esas dos zonas fijas.

## Non-goals / out of scope
- Dar responsable a deals, piezas de contenido o citas. Hoy solo las tareas lo tienen; añadirlo es
  un cambio de datos con su propia spec.
- Un Inicio distinto por rol (ventas, contenido, dirección).
- Personalizar Inicio en el móvil (critique F11): va en la tanda de arreglos `adapt`.
- Los arreglos técnicos del audit y los de texto, color y accesibilidad del critique (F4–F6,
  F8–F10, F12–F14, F16, F17, F19 y audit 1–25): van por FTD después de esta spec. La franja nueva
  sí debe cumplirlos desde el principio (ver «What it must respect»).
- Acciones en la franja más allá de «marcar hecho»: reprogramar, reasignar, posponer, comentar.
- Notificaciones, correos o avisos nuevos derivados de «Hoy».
- Contar, puntuar o resumir el día con IA, gráficas o rachas.
- Cambiar qué cuenta como «contenido atrasado» o «seguimiento vencido»: se usan las definiciones
  que ya aplica el CRM.

## Users & context
El equipo operativo de Noxy (PRODUCT.md, `## Users`). Caso principal: una persona que abre el CRM
a primera hora, en el ordenador o en el móvil, para saber qué le toca. Caso secundario: alguien
que vuelve a Inicio a mitad del día para ver qué queda.

## What the user can do
- Cualquier persona con sesión iniciada que entra en Inicio ve la franja «Hoy» con lo que le
  corresponde y lo que su rol le permite ver.
- Puede abrir cualquier fila de la franja y llegar al elemento en su pantalla: la tarea, el deal y
  la cita en su propia vista; la pieza de contenido en el calendario de su cliente (no hay página
  propia de cada pieza).
- Puede marcar como hecha una tarea suya o un seguimiento de deal desde la fila, y deshacerlo justo
  después.
- No puede quitar, mover ni ocultar la franja «Hoy». La franja de cifras tiene sitio fijo, pero su
  contenido lo elige cada persona: son sus widgets de cifra, que sigue añadiendo, quitando y
  ordenando como hoy. Los demás widgets van debajo y se personalizan igual que ahora.
- Quien no tenga permiso para un módulo (por ejemplo Contenido) no ve filas de ese módulo.

## What result they get
Referencia para aprobar (boceto, escritorio; en móvil las mismas zonas en una columna):

```text
┌───────────────────────────────────────────────────────────────────────┐
│ [avatar] Arrancamos el día, Noelí                                     │
│          Viernes, 18 de diciembre · último empujón de la semana       │
│ ── Hoy ─────────────────────────────────────────────────────────────  │
│ ● Tarea vencida   Llamar a Casa Alba           vence ayer    [✓] →    │
│ ● Contenido       Yolanda N. — AUDIO           atrasada 2 d       →   │
│ ● Seguimiento     Redes para Casa Alba         hoy           [✓] →    │
│   Cita            Revisión con KMorfin         12:00              →   │
│   Tarea           Enviar cotización            hoy           [✓] →    │
│                                   Ver 3 más en Tareas · Contenido     │
├───────────────────────────────────────────────────────────────────────┤
│ Cobros (mes) 6,500 MXN │ Clientes 4 │ Citas próximas 1 │ Pipeline …   │  ← franja dividida
├───────────────────────────────────────────────────────────────────────┤
│ widgets personalizables (como hoy)                                    │
└───────────────────────────────────────────────────────────────────────┘
```

La referencia aprobada es este boceto. La comprobación compara capturas reales a 1440×900 y a
375×812 con él: mismas zonas, mismo orden, mismo contenido por fila (tipo, título, cuándo, acción).

## What it must respect
- `DESIGN.md`: franja dividida para cifras, sin tarjetas anidadas ni grids de tarjetas idénticas,
  acento saturado ≤ ~10%, sin sombra en reposo, Open Sauce Two, etiquetas ≥ 12px, color nunca como
  única señal, entradas breves solo con `prefers-reduced-motion: no-preference`.
- `PRODUCT.md`: móvil con el mismo peso que el escritorio; WCAG 2.2 AA (teclado, foco visible,
  objetivos táctiles ≥ 44px en móvil, nombres accesibles legibles).
- Constitución, regla 21: controles alcanzables con teclado y con foco visible; los avisos de
  estado usan `role="status"`.
- Permisos por módulo que ya aplica el CRM (`hasPermission`/`firstAllowedPath`): «Hoy» no muestra
  lo que el rol no puede abrir.
- «Hoy» se calcula en la zona horaria de la organización, como ya hace el saludo.
- El saludo conserva titular y línea de fecha tal como están (decisión del FTD
  `inicio-saludo-movil`, 2026-12-18: el saludo se ve entero en el móvil).
- La personalización actual de widgets y pestañas de cada persona se conserva tal cual.
- El modo degradado sin base de datos (`DbUnavailableNotice`) sigue funcionando.
- Marcar hecho desde «Hoy» deja el elemento en el mismo estado que si se marcara en su pantalla.

## How it proves it
- Pruebas automáticas de la selección y el orden de «Hoy» con casos fijos (vencidas, hoy, mañana,
  sin fecha, otra persona, sin permiso, cero elementos, más de cinco), ejecutadas por la suite del
  proyecto; su salida queda en la verificación.
- Capturas a 1440×900 y 375×812 con una cuenta de prueba, comparadas con el boceto de arriba,
  guardadas en `02-DOCS/wiki/sdd/verifications/`.
- Recorrido con teclado (Tab hasta marcar hecho, deshacer) anotado en la verificación.
- Nuevo `/impeccable critique` de Inicio: F1, F2 y F3 deben salir `fixed` en «Since Last Run».

## Behaviour
- Main path:
  - La franja «Hoy» va justo debajo del titular y la línea de fecha del saludo, y sustituye la
    frase de estado del saludo.
  - Reúne cuatro fuentes: tareas asignadas a quien mira (vencidas y con fecha de hoy); seguimientos
    de deals de la organización vencidos o de hoy; piezas de contenido de la organización
    atrasadas; citas de la organización de hoy que aún no han terminado.
  - Orden: primero lo vencido o atrasado (lo más antiguo arriba), después lo de hoy (las citas por
    hora; el resto por fecha). Cada fila dice tipo, título, cuándo («vence ayer», «atrasada 2 d»,
    «12:00», «hoy») y lleva a su elemento.
  - Lo vencido se distingue con texto, no solo con color.
  - Muestra como máximo tres filas (cinco hasta 2026-12-20, ver Revisions); si hay más, un enlace «Ver N más» por cada destino que tenga
    filas ocultas.
  - Tareas y seguimientos llevan «Marcar hecho». Al pulsarlo, la fila sale de la lista, aparece un
    aviso con «Deshacer» y el cambio queda guardado.
  - En una tarea, «hecho» la deja completada. En un seguimiento, «hecho» deja el deal sin
    seguimiento pendiente y añade a su historial una actividad «Seguimiento hecho». «Deshacer»
    devuelve el seguimiento a su fecha anterior y retira esa actividad.
  - Debajo de «Hoy», la franja de cifras: los widgets de cifra que la persona tiene elegidos, en su
    orden, juntos en un solo bloque dividido y con la etiqueta completa. Debajo, el resto de widgets.
- Edge cases (cifras):
  - Persona sin ningún widget de cifra: la franja de cifras no se muestra y lo dice el modo
    «Personalizar».
  - Más cifras de las que caben en una fila: la franja continúa en otra fila del mismo bloque, sin
    convertirse en tarjetas sueltas.
- Edge cases:
  - Nada pendiente: «Hoy» muestra una sola línea «Estás al día» y, si la hay, la próxima cita.
  - Sin permiso para un módulo: sus filas no aparecen y no cuentan en «Ver N más».
  - Persona sin tareas asignadas: ve igualmente lo de la organización.
  - Títulos largos: se recortan con puntos suspensivos y el título completo sigue disponible para
    lectores de pantalla.
  - Un elemento completado en otra pantalla desaparece de «Hoy» la próxima vez que se carga Inicio.
- Error paths:
  - Si una fuente no carga, las demás se muestran y una línea dice qué parte no se pudo cargar.
  - Si marcar hecho falla, la fila vuelve a su sitio y un aviso dice que no se guardó.
  - Sin base de datos: se mantiene el aviso de modo degradado actual y «Hoy» no inventa datos.

## Acceptance criteria
- Given una persona con 2 tareas vencidas hace 3 y 2 días, 1 pieza de contenido atrasada 1 día y
  1 cita a las 12:00 de hoy, When abre Inicio a las 9:00, Then la franja «Hoy» aparece sobre las cifras y los widgets, sin
  desplazarse, a 1440×900 y a 375×812, y lista las 2 tareas, después el contenido, después la cita.
- Given que el saludo antes decía una frase de estado, When se abre Inicio, Then esa frase ya no
  aparece y el titular y la fecha del saludo siguen visibles.
- Given una tarea asignada a otra persona, When abro Inicio, Then esa tarea no aparece en mi «Hoy».
- Given un rol sin permiso de Contenido, When abre Inicio, Then no ve filas de contenido.
- Given 8 elementos para hoy, When se abre Inicio, Then se ven 3 filas y enlaces «Ver N más» cuyos
  números suman 5.
- Given una tarea mía en «Hoy», When pulso «Marcar hecho», Then la fila desaparece, un aviso con
  `role="status"` ofrece «Deshacer», y al abrir Tareas la tarea figura como completada.
- Given que acabo de marcar hecha una tarea, When pulso «Deshacer», Then la fila vuelve y la tarea
  vuelve a estar pendiente en Tareas.
- Given un seguimiento de deal en «Hoy», When pulso «Marcar hecho», Then deja de figurar como
  seguimiento vencido en Pipeline y el historial del deal muestra «Seguimiento hecho».
- Given que acabo de marcar hecho un seguimiento, When pulso «Deshacer», Then vuelve a figurar en
  Pipeline con su fecha anterior y el historial ya no muestra esa actividad.
- Given que no hay nada pendiente, When abro Inicio, Then «Hoy» muestra solo «Estás al día» (y la
  próxima cita si existe).
- Given que una fuente falla, When abro Inicio, Then el resto de filas se muestra y una línea dice
  qué no se pudo cargar.
- Given solo teclado, When recorro Inicio con Tab, Then llego a cada fila de «Hoy» y a su
  «Marcar hecho» con foco visible, antes que a las cifras.
- Given una persona con 4 widgets de cifra elegidos, When se inspecciona Inicio a 1440×900, Then
  esas 4 cifras están en un único bloque con divisores, sin tarjetas separadas, en el orden que
  ella eligió.
- Given mi personalización de widgets actual, When se despliega esto, Then mis widgets de cifra
  están en la franja de cifras y el resto sigue en el mismo orden debajo; no he perdido ninguno.
- Given una persona sin widgets de cifra, When abre Inicio, Then no ve franja de cifras vacía.

## Points to clarify
- **suposición tomada** — «hecho» en un seguimiento = sin seguimiento pendiente + actividad
  «Seguimiento hecho» en el historial; «Deshacer» revierte ambas. *Base:* decisión de la dueña,
  2026-12-18. *Riesgo:* si el equipo quiere fijar ya el próximo seguimiento, falta ese paso.
- **suposición tomada** — la franja de cifras se compone de los widgets de cifra de cada persona,
  elegidos como hoy. *Base:* decisión de la dueña, 2026-12-18; nadie pierde su personalización.
  *Riesgo:* quien tenga muchas cifras obtiene una franja larga.
- **suposición tomada** — máximo tres filas visibles (eran cinco; revisada el 2026-12-20). *Base:* la
  crítica F1 de Inicio mostró que cinco filas ocupaban el primer pliegue en las tres vistas; con tres
  se ve el inicio de las cifras. *Riesgo:* si el equipo suele tener más de tres vencidas, «Ver N más»
  se convierte en el camino principal.
- **suposición tomada** — el aviso de «Deshacer» dura unos segundos y se puede alcanzar con
  teclado. *Base:* el CRM ya tiene avisos con acción «Deshacer» (`useToast`, 6 s; corregido el
  2026-12-18 al planificar). *Riesgo:* si ese aviso no es accesible con teclado, «Hoy» necesita su
  propia región de estado.
- **suposición tomada** — las citas de hoy que ya terminaron no aparecen. *Base:* «Hoy» es lo que
  queda por hacer. *Riesgo:* alguien que quiera registrar el resultado de la cita la pierde de vista.
- **suposición tomada** — las piezas de contenido y las citas se muestran de toda la organización
  porque no tienen responsable (decisión de la dueña, 2026-12-18). *Riesgo:* en un equipo grande la
  franja se llena de lo ajeno; entonces toca la spec de responsables.
- **suposición tomada** — quien ve «Hoy» puede marcar hecho cualquier tarea suya y cualquier
  seguimiento de la organización. *Base:* el CRM no separa ver de editar y entrar en Inicio ya exige
  el permiso de CRM (decisión de la dueña, 2026-12-18). *Riesgo:* alguien cierra el seguimiento de un
  deal que lleva otra persona.
- **decisión diferida** — separar «ver» de «editar» en los permisos por módulo.
- **decisión diferida** — responsable para deals, contenido y citas.
- **decisión diferida** — Inicio por rol.
- **área no formulable** — qué pasa con el bloque «Agenda» de la sidebar cuando «Hoy» ya muestra las
  citas del día: puede sobrar, o servir en otras pantallas.

## Revisions
- 2026-12-18 — borrador inicial tras critique y audit de Inicio; alcance elegido por la dueña:
  cuatro fuentes, tareas propias y resto de la organización, ir + marcar hecho, parar en cada fase.
- 2026-12-18 — revisión con ojos frescos: orden del primer criterio fijado con fechas; añadidos
  deshacer de seguimiento y permiso de edición. Respuestas de la dueña: seguimiento hecho = quitar
  fecha + actividad; la franja de cifras son los KPI de cada persona.
- 2026-12-18 — tras `analyze` (F1, F12), enmienda aprobada por la dueña: se retira el criterio «un
  rol que puede ver Pipeline pero no editarlo no ve "Marcar hecho"» porque el CRM no separa ver de
  editar; la fila de contenido lleva al calendario de su cliente.
- 2026-12-20: máximo de filas de cinco a tres, por la crítica F1 de Inicio (la franja ocupaba el primer
  pliegue en las tres vistas); decidido por la dueña. Criterio de 8 elementos: 3 filas y «Ver N más» que suman 5.
- 2026-12-20: «Hoy» no se pinta mientras se edita («Personalizar»), por la crítica F30 de Inicio (empujaba lo editable de 244 a 588 px); vuelve al pulsar «Listo». Decidido por la dueña al pedir «Modo edición». No cambia el contenido de la franja.
- 2026-12-20: las piezas de contenido de una misma clienta son una sola fila en «Hoy» («Angie Lomeli · 3 piezas», con el atraso mayor y enlace a la clienta, sin «Marcar hecho»), por la crítica F22 de Inicio; decidido por la dueña («quiero agruparlo por clienta»). El tope de tres filas cuenta la fila agrupada como una, y «Ver N más» y la cabecera cuentan piezas, no filas. Solo contenido: tareas, seguimientos y citas no se agrupan.
