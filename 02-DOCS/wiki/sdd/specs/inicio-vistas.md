---
type: spec
title: Spec — Inicio con vistas editables (Mi día, Ventas, Contenido)
description: WHAT y WHY de varias vistas de Inicio, cada una con su propio diseño editable, con «Hoy» fijo arriba y un widget nuevo de publicaciones de la semana.
tags: [sdd, spec, design, inicio]
timestamp: 2026-12-19T20:30:00Z
topic: sdd
slug: inicio-vistas
branch: inicio-vistas
status: approved
---

# Spec — Inicio con vistas editables

> Slug: `inicio-vistas` · Status: approved (por la dueña, 2026-12-19: «Aprobada, al plan») · Created: 2026-12-19
> Inherits: [constitution](../constitution.md) · `PRODUCT.md` · `DESIGN.md` · [spec inicio-hoy](inicio-hoy.md)
> Origen: critique de Inicio 25/40 (`.impeccable/critique/2026-12-19T20-09-03Z__app-page-tsx.md`, hallazgos F6, F7, F8, F10, F16 y la pregunta 3: ¿vistas fijas en vez de un lienzo?). La dueña eligió «A: vistas editables» el 2026-12-19.

## Problem & why
Inicio tiene un solo lienzo por persona. El diseño de arranque mezcla cifras y listas de ventas,
de contenido y de agenda; quien trabaja una cosa a la vez ve las otras dos de relleno, y quien
quiere otra mezcla tiene que desmontar y rearmar el lienzo cada vez. La critique de Inicio lo
detecta en tres sitios: la cifra «Clientes en Bóveda» abre la primera franja sin contexto, la misma
cita sale tres veces (Hoy, Agenda y cifra) y el modo edición muestra un lienzo distinto al de lectura.
Como cada persona tiene un solo diseño guardado, cambiar de foco (de ventas a contenido, por
ejemplo) obliga a editarlo.

## Cost of not building it
Cada persona sigue armando a mano el Inicio que necesita, o lo ignora. No hay pérdida medible de
ingresos; el coste es tiempo diario, una pantalla de arranque que mezcla cosas y la critique de Inicio
sin mover de ~25/40. No sé cuántas personas personalizan hoy su Inicio: ese dato no está medido.

## The cheapest alternative
Un botón «Cargar diseño: Mi día / Ventas / Contenido» en el selector de widgets (opción C de la
propuesta): sin migración y sin selector nuevo. No basta porque solo reemplaza el único lienzo: quien
alterna entre dos focos vuelve a perder su edición cada vez y la mezcla reaparece al añadir cosas.
*Objeción registrada:* la spec `inicio-hoy` (aprobada el 2026-12-18) dejó «un Inicio distinto por
rol (ventas, contenido, dirección)» fuera de alcance, y cada vista es un diseño más que mantener por
persona. La dueña decide seguir con vistas editables; esta spec **revierte ese punto fuera de alcance**
(ver Revisions). Las vistas no se ligan al rol: son de cada persona y no cambian lo que su rol puede ver.

## Goals
- Quien abre Inicio ve, bajo «Hoy», el diseño de una vista con un nombre que dice para qué sirve.
- Cada persona tiene tres vistas de partida, «Mi día», «Ventas» y «Contenido», con un diseño
  preparado, y puede editar cada una sin afectar a las otras.
- Quien ya personalizó su Inicio no pierde nada: ese diseño pasa tal cual a «Mi día».
- Inicio abre en la última vista que la persona usó.
- Cada persona puede crear vistas nuevas, renombrarlas y borrarlas.
- «Contenido» tiene un widget propio: las publicaciones de la semana, por cliente.

## Non-goals / out of scope
- Ligar las vistas al rol o al permiso de una persona (no cambia lo que cada rol puede ver).
- Compartir una vista con otra persona o fijar vistas para toda la organización.
- Cambiar «Hoy», sus filas o sus acciones: es el mismo en todas las vistas.
- Un filtro dentro de «Hoy» (hallazgo F6): las vistas no lo sustituyen porque «Hoy» no cambia.
- Resolver la duplicación de citas (F1, F16) y las etiquetas de cifras (F8) fuera de los diseños de
  partida: van por su propio lote; los diseños de partida solo evitan duplicar una cita.
- Reordenar las vistas a mano (el orden es el de creación).
- Un editor de vistas separado: se edita con «Personalizar», como hoy.
- Datos nuevos por pieza de contenido (el widget nuevo usa solo lo que ya guarda el CRM).

## Users & context
El equipo operativo de Noxy (PRODUCT.md, `## Users`), en el ordenador y en el móvil con igual peso.
Caso principal: alguien que alterna durante el día entre vender, resolver contenido y revisar su
agenda. Caso secundario: alguien que solo usa una de las tres.

## What the user can do
- Cambiar de vista desde un selector junto al saludo; la vista elegida se recuerda para la próxima
  vez que abra Inicio.
- Ver, bajo «Hoy», solo lo que esa vista tiene, y editar esa vista con «Personalizar» (agregar,
  quitar y ordenar widgets y pestañas) sin tocar las demás.
- Crear una vista nueva, renombrarla y borrarla.
- Devolver una de las tres vistas de partida a su diseño inicial.
- No puede quitar ni mover «Hoy»; no puede borrar su última vista.

## What result they get
Referencia para aprobar (boceto, escritorio; en móvil el selector pasa a una fila desplazable bajo
el saludo):

```text
┌───────────────────────────────────────────────────────────────────────┐
│ [avatar] Sigamos con el día, Noelí                          [Personalizar]
│          Sábado, 19 de diciembre                                      │
│ [ Mi día ]  Ventas   Contenido   Pipeline de mayo   [+ Nueva vista]   │  ← selector
│ ── Hoy ────────────────────────────────────────────────────────────── │
│  (igual en todas las vistas)                                          │
├───────────────────────────────────────────────────────────────────────┤
│ franja de cifras de ESTA vista                                        │
├───────────────────────────────────────────────────────────────────────┤
│ widgets de ESTA vista                                                 │
└───────────────────────────────────────────────────────────────────────┘
```

Diseños de partida (widgets existentes; los nombres son el `label` exacto del selector de widgets):

| Vista | Cifras | Bajo la franja |
|---|---|---|
| Mi día | Tareas pendientes (KPI), Citas próximas (KPI), Seguimientos vencidos (KPI), Pagos por cobrar (KPI) | Actividad reciente |
| Ventas | Pipeline activo, Tasa de cierre, Ingreso del mes, Pagos por cobrar | Deals por etapa, Seguimientos vencidos (lista), Pagos recientes (lista) |
| Contenido | Piezas de hoy, Pendientes del mes, Calendarios activos | Publicaciones de la semana (nuevo), En edición (lista), Próximas piezas (lista) |

Las pestañas de la tabla de las tres vistas de partida son las que Inicio trae hoy por defecto. Qué widgets son cifras y cuáles van debajo sigue decidiéndolo el propio tipo de widget, como hoy: una vista no guarda esa partición aparte.

La referencia aprobada es este boceto. La comprobación compara capturas reales a 1440×900 y a
375×812 con él. Cuentan estos rasgos: las zonas van en el orden del boceto (saludo, selector, «Hoy»,
cifras, widgets), el selector se ve sin desplazar la página y cada diseño de partida lleva los
widgets de la tabla.

## What it must respect
- `inicio-hoy` y sus decisiones: «Hoy» fijo, saludo, franja dividida de cifras, edición en escritorio
  y móvil (decisión de 2026-12-18); «Hoy» sigue sin caché y en la zona horaria de la organización.
- `DESIGN.md`: sin tarjetas anidadas ni sombra en reposo, acento saturado ≤ ~10 %, etiquetas ≥ 12 px,
  color nunca como única señal, movimiento solo con `prefers-reduced-motion: no-preference`.
- `PRODUCT.md` y constitución (regla 21): el selector de vistas se maneja con teclado, tiene foco
  visible y objetivos táctiles ≥ 44 px en móvil; los avisos usan `role="status"`. Regla 22: a 375 px la
  página no se desplaza en horizontal; solo el selector, dentro de sí mismo.
- La personalización actual de cada persona (widgets y pestañas) se conserva sin pérdida.
- La base es de producción: el cambio de datos es aditivo y reversible, y no borra ni reescribe lo
  guardado hoy. Es tier 2 en `rsc risk` (esquema de base): revisión de tres refutadores y aprobación
  humana para fusionar.
- Los permisos de módulo que ya aplica el CRM siguen mandando. El widget nuevo «Publicaciones de la
  semana» respeta el permiso de Contenido (como «Hoy»); los widgets que ya existen no cambian.
- Si la lectura de las vistas falla, Inicio sigue cargando con un diseño por defecto, sin error
  que bloquee «Hoy»; el selector se oculta y no se ofrece crear ni cambiar de vista hasta que la lectura vuelva.

## How it proves it
- Pruebas automáticas, con la suite del proyecto, de: elegir la vista de apertura, la migración de
  un diseño existente a «Mi día», crear, renombrar y borrar vistas (incluida la última), restaurar
  una vista de partida y validar nombres. Su salida queda en la verificación.
- Una prueba sobre una copia de la base con diseños guardados reales: antes y después de la
  migración, cada persona tiene el mismo diseño en «Mi día».
- Capturas a 1440×900 y 375×812 con una cuenta de prueba, comparadas con el boceto, guardadas en
  `02-DOCS/wiki/sdd/verifications/`.
- Recorrido con teclado del selector (Tab, flechas, Enter) anotado en la verificación.
- Nuevo `/impeccable critique` de Inicio: F6 queda `still open` (no se aborda); F10 se reevalúa; F7 y F16 solo pueden
  cambiar por efecto de los diseños de partida, y se anota si cambiaron.

## Behaviour
- Main path:
  - Una persona entra en Inicio y ve el saludo, el selector de vistas, «Hoy» y el diseño de la última
    vista que usó; la primera vez, «Mi día».
  - Cambiar de vista cambia solo lo que hay bajo «Hoy», y se recuerda en el siguiente acceso.
  - «Personalizar» edita la vista en pantalla; «Listo» guarda en esa vista. Las otras no cambian.
  - Crear una vista pide un nombre y un punto de partida a elegir entre «Mi día», «Ventas»,
    «Contenido» o vacía; es una copia editable. Cada persona puede tener hasta 8 vistas. Renombrar no
    pide confirmación y borrar sí.
  - «Publicaciones de la semana» lista, por cliente, las piezas de contenido de la semana en curso (lunes
    a domingo, zona de la organización) con su estado; cada fila abre el calendario del cliente.
- Edge:
  - Una persona sin diseño guardado ve los tres diseños de partida; una con diseño guardado lo
    encuentra en «Mi día», y «Ventas» y «Contenido» arrancan con el diseño de partida.
  - Borrar la vista en pantalla lleva a la anterior; no se puede borrar la última vista.
  - Dos vistas con el mismo nombre (sin distinguir mayúsculas) no se aceptan.
  - Un widget eliminado del catálogo desaparece de las vistas sin romper la pantalla.
  - Con muchas vistas, el selector se desplaza horizontalmente sin partir el texto de un nombre.
- Error:
  - Si guardar una vista falla, el cambio queda visible y se avisa «No se guardó tu cambio» con
    reintento, igual que hoy.
  - Si no se puede leer la lista de vistas, se muestra un diseño por defecto y un aviso discreto.

## Acceptance criteria
- Given una persona con un diseño guardado, When entra en Inicio por primera vez tras el cambio,
  Then «Mi día» muestra exactamente sus widgets y pestañas de antes y «Ventas» y «Contenido» muestran
  sus diseños de partida.
- Given una persona sin diseño guardado, When entra en Inicio, Then ve «Mi día» con el diseño de
  partida de la tabla y el selector con las tres vistas.
- Given la vista «Ventas» abierta, When pulsa «Personalizar», quita un widget y pulsa «Listo», Then
  «Mi día» y «Contenido» conservan sus widgets.
- Given que cerró Inicio en «Contenido», When vuelve a entrar, Then se abre en «Contenido».
- Given una persona con una sola vista, When intenta borrarla, Then no puede.
- Given una persona con 8 vistas, When intenta crear otra, Then no puede y el mensaje dice el máximo.
- Given que crea una vista eligiendo «Ventas» como punto de partida, When la abre, Then tiene los widgets
  de «Ventas» y editarla no cambia la original; con «vacía» solo tiene «Hoy».
- Given una vista llamada «Ventas», When intenta renombrar otra a «ventas», Then se rechaza con un
  mensaje que dice por qué.
- Given una vista de partida editada, When pulsa «Restaurar diseño inicial», Then recupera los widgets
  de la tabla y no cambia las otras vistas.
- Given piezas de contenido con fecha en la semana en curso, When abre «Publicaciones de la semana»,
  Then las ve agrupadas por cliente con su estado, y las de otra semana no salen.
- Given la lectura de vistas caída, When entra en Inicio, Then ve «Hoy» y un diseño por defecto, sin
  pantalla de error.
- Given un nombre de vista vacío, de solo espacios o de más de 30 caracteres, When intenta guardarlo,
  Then se rechaza con un mensaje que dice por qué; con espacios al inicio o al final, se guardan recortados.
- Given una vista llamada «Ventas», When intenta renombrar otra a «ventas» o a « Ventas », Then se rechaza
  (la comparación ignora mayúsculas y espacios de los extremos).
- Given una vista de partida que la persona borró, When abre «Nueva vista», Then puede volver a
  crearla a partir del diseño de partida con su nombre original.
- Given un rol sin permiso de Contenido, When abre una vista con «Publicaciones de la semana», Then el
  widget no muestra piezas ni clientes de contenido.
- Given el selector de vistas en móvil (375 px), When lo recorre con el pulgar, Then cada opción
  mide al menos 44 px, el nombre no se parte y la página no tiene desplazamiento horizontal (el selector se desplaza dentro de sí mismo).

## Points to clarify
- **suposición tomada** — Tope de 8 vistas por persona, decidido por la dueña (2026-12-19). *Base:* cabe en
  el selector con desplazamiento y acota la lista (regla 23). *Riesgo:* si alguien necesita más, se sube.
- **suposición tomada** — Una persona nueva de la organización ve las tres vistas de partida, como quien no
  tenía diseño guardado; decidido por la dueña (2026-12-19).
- **suposición tomada** — Se puede borrar cualquier vista menos la última. «Restaurar diseño inicial»
  existe solo en las tres de partida mientras no se borren; si se borró una, se vuelve a crear con su
  nombre desde «Nueva vista» (criterio de aceptación arriba). *Base:* quien pidió «crear y renombrar» pidió control sobre sus
  vistas. *Riesgo:* si borra «Mi día», el diseño heredado se pierde (hay confirmación al borrar).
- **suposición tomada** — Los nombres van de 1 a 30 caracteres y son únicos por persona sin distinguir
  mayúsculas. *Base:* cabe en el selector y en una línea. *Riesgo:* si hay nombres más largos, el
  selector se desplaza.
- **suposición tomada** — La semana de «Publicaciones de la semana» va de lunes a domingo, en la zona
  de la organización. *Base:* así cuenta el calendario de contenido. *Riesgo:* si trabajan de
  domingo a sábado, la primera fila cambia.
- **suposición tomada** — Las pestañas de la tabla de Inicio van por vista, junto con los widgets, y las
  vistas de partida llevan las pestañas por defecto de hoy. *Base:* un diseño ya incluye las dos cosas. *Riesgo:* quien quiera pestañas compartidas tendrá que
  repetirlas en cada vista.
- **decisión diferida** — Reordenar las vistas arrastrando.
- **decisión diferida** — Compartir una vista o fijar vistas por organización o por rol.


## Revisions
- 2026-12-19 — Aprobada por la dueña: «Aprobada, al plan».
- 2026-12-19 — La dueña cerró: máximo 8 vistas, punto de partida a elegir al crear (las tres o vacía) y
  persona nueva con las tres de partida.
- 2026-12-19 — Revisión en frío (sin blockers): se citan los `label` exactos de la tabla, se declara que
  la partición cifras/lista no se guarda, se añaden criterios de nombre y del permiso del widget nuevo, y
  se aclara la regla 22 y el selector con la lectura caída.
- 2026-12-19 — Borrador. La dueña respondió: «Pasa a Mi día» (diseño actual), «La última que usó»,
  «Incluir el widget nuevo» y «Crear y renombrar». Esto revierte el no-objetivo de `inicio-hoy` sobre
  «un Inicio distinto por rol», que queda aquí como decisión de la dueña, no por rol sino por persona.
- 2026-12-20: el preset de Contenido pasa a widgets de contenido existentes por la crítica F4 de Inicio; decidido por la dueña al pedir los P1; las vistas ya guardadas no cambian, solo las virtuales y las nuevas «desde Contenido».
- 2026-12-20: modo edición, por la crítica F16 y F17 de Inicio. Cambiar de vista (o crear, restaurar o borrar una) ya no cierra el modo «Personalizar»: sigue activo sobre la vista nueva y la fila de edición dice «Editando «<vista>»». Entrar en edición ya no abre solo el panel de agregar; se abre con «Agregar widgets o pestañas». Decidido por la dueña al pedir «Modo edición»; no cambia lo guardado.
- 2026-12-20: el preset de «Mi día» cambia a cuatro cifras (tareas pendientes, citas próximas, seguimientos vencidos, pagos por cobrar) y «Actividad reciente», por la crítica F5 de Inicio: la lista de seguimientos vencidos y los eventos de Google repetían lo de «Hoy». Decidido por la dueña («sustitúyelo»). Solo cambian las vistas virtuales y las nuevas «desde Mi día»; las ya guardadas no se tocan.
- 2026-12-20: modo edición, por las críticas F13 y F15 de Inicio; decididos por la dueña. Las cifras se editan sobre la misma rejilla y celda que se leen. «Listo» y el estado de guardado viven en una barra pegajosa arriba (no `fixed`); el encabezado solo ofrece «Personalizar» fuera de edición y el foco acompaña al botón.
