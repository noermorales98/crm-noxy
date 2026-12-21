---
type: spec
title: Spec — Rediseño del detalle de una cita
description: WHAT y WHY del rediseño de la página de una cita en forma Antes · Reunión · Después.
tags: [sdd, spec, citas, impeccable]
timestamp: 2026-12-20T09:20:00Z
topic: sdd
slug: cita-detalle-rediseno
status: approved
branch: main
---

# Spec — Rediseño del detalle de una cita

> Slug: `cita-detalle-rediseno` · Status: approved (dueña, 2026-12-20) · Created: 2026-12-20
> Inherits: [constitution](../constitution.md)

## Problem & why
La dueña abre una cita sobre todo al terminar la reunión, en escritorio, para convertir lo hablado en trabajo. Hoy la nota
ocupa toda la pantalla como un muro, la barra superior mezcla «Acciones», «Sugerir con IA», «Preguntar a la IA» y ⋯ con
iconos ambiguos, y los datos de la cita van en una fila de pastillas. Lo que importa (los siguientes pasos) queda al lado o,
en móvil, al final. Dijo: «no me gusta como está el UX UI, quiero que lo rediseñes de la mejor manera».

## Cost of not building it
Cada cita revisada cuesta desplazarse por miles de píxeles, y las tareas se aceptan una por una o se olvidan. La crítica de
impeccable la dejó en 23/40 aun después de los arreglos puntuales.

## The cheapest alternative
Seguir puliendo la página actual (ya se hizo una ronda de 16 arreglos). No basta: la queja es de estructura (qué manda en
la pantalla), y la estructura no cambia con pulido.

## Goals
- Al abrir una cita que ya pasó, lo primero que se ve son los siguientes pasos por decidir, y se pueden aceptar en bloque.
- La nota deja de ser un muro: se ve resumida con su índice y se abre completa a petición.
- La barra tiene una sola acción principal con texto; el resto va en «Más».
- Los datos de la cita se leen como una línea de metadatos con etiquetas, sin pastillas.
- La misma página sirve antes de la reunión: en una cita futura manda «Antes».

## Non-goals / out of scope
- Editar una sugerencia antes de aceptarla; casillas de selección para aceptar solo algunas.
- Traer «lo pendiente de la cita anterior» con el mismo contacto.
- Cambiar la API de sugerencias, notas o citas; cambiar la lista /appointments.
- Cambiar el mundo visual de Noxy (colores, tipos, componentes base).
- Un modo nuevo de lectura de la nota, resúmenes nuevos con IA o traducciones.

## Users & context
Personas de la organización con acceso a Citas, en escritorio principalmente, después de una reunión con un cliente
(ejemplo real: «Sesión de revisión con Azucena», nota de Granola larga, 5 sugerencias).

## What the user can do
- Ver de un vistazo con quién, de qué deal, cuándo, dónde y el estado de la cita.
- Decidir cada siguiente paso (agregar, descartar, entendido) o agregar todas las tareas de una vez.
- Agendar la próxima sesión sugerida desde su tarjeta.
- Registrar el resultado (se hizo / no asistió) cuando falta.
- Leer la nota resumida, saltar a una sección por su índice o abrirla completa; escribir o vincular notas.
- Desde «Más»: editar o reprogramar, cambiar estado, cancelar, eliminar, preguntar a la IA, agregar nota, sincronizar Granola,
  elegir modelo para sugerir, copiar enlace, desvincular Granola.
Las mismas personas que hoy pueden ver y editar la cita; no cambia quién puede qué.

## What result they get
En escritorio la pantalla sigue la imagen de tres columnas que mandó la dueña el 2026-12-20 (revisión 2, abajo):
`.impeccable/mocks/decision/3-columnas-referencia.png`. En móvil todo queda en una columna.

## What it must respect
- Decisiones previas: estado NO_SHOW «No asistió»; cancelar borra el evento de Google y ofrece avisar; eliminar pide
  confirmación; el foco vuelve al botón del menú; notas con los colores del tema (claro y oscuro); objetivos de 44 px en móvil.
- Contratos existentes de sugerencias: aceptar crea tarea/cita/contacto; una cita sugerida con fecha pasada no se agenda.
- La IA del CRM («Preguntar a la IA») y el menú de modelos siguen disponibles.

## How it proves it
Pruebas de contrato del fuente y unitarias de las funciones puras en `npm test`; `tsc` limpio; eslint sin errores nuevos;
capturas en :3000 de la cita de ejemplo en escritorio (1440) y móvil (390), claro y oscuro (por tokens), comparadas con el
boceto; revisor de contexto limpio y revisión final de impeccable.

## Behaviour
> Revisión 2 (vigente en escritorio): cabecera fina (volver, título, «Preguntar a la IA» como acción principal con texto, «Más»).
> Debajo, tres columnas: **datos** (estado, Con, Deal, Cuándo, Tipo, Dónde, Correo, Teléfono, descripción; «Editar o
> reprogramar»; «¿Cómo terminó?» con «Se hizo»/«No asistió» si falta; en cita futura «Escribir nota de preparación»),
> **nota** (título, fuente y hora, chips de secciones que llevan a cada una, secciones plegables con «N puntos», la primera
> abierta) y **siguientes pasos** (tareas con fecha, «Descartar» y «Agregar», «Agregar las N tareas» junto al título del
> grupo, recomendaciones, próxima sesión, «Sugerir pasos» con elección de modelo, y al pie «N ya decididas · …»).
> En móvil: datos, pasos (o nota primero si la cita es futura) y nota. Lo de abajo describe la revisión 1, ya sustituida.
- Cita pasada: cabecera (volver «Citas agendadas», título, estado, metadatos con etiquetas, «Sugerir pasos», «Más»);
  luego «Después · N pasos por decidir» abierto (aviso «¿Cómo terminó?» si falta resultado; tareas agrupadas con fecha,
  «Agregar», «Descartar» y «Agregar las N tareas»; recomendaciones con «Entendido»; resumen «N ya decididas» desplegable
  con enlaces a lo creado); luego «Reunión · nota de …» con su primera sección, índice de secciones y «Leer nota completa»;
  luego «Antes · descripción», plegada en una línea. Un riel fino marca las tres fases.
- Cita futura: «Antes» abierto arriba (descripción, «Unirse» si hay enlace, escribir nota de preparación); «Reunión»
  explica que las notas llegan al terminar; «Después» no aparece hasta que haya sugerencias.
- Próxima sesión sugerida: tarjeta a la derecha en escritorio y bajo «Después» en móvil, con «Agendar».
- Bordes: sin notas, sin sugerencias, sugerencias generándose, error al cargar (con reintentar), cita cancelada, varias notas.

## Acceptance criteria
- Given una cita pasada con sugerencias, When se abre, Then la primera sección bajo la cabecera es «Después» con el recuento.
- Given 4 tareas sugeridas, When se pulsa «Agregar las 4 tareas», Then se crean las 4 y el recuento baja a las restantes.
- Given una nota larga, When se abre la cita, Then se ve solo su primera sección y el índice; «Leer nota completa» la muestra entera.
- Given la cabecera, Then hay una sola acción principal con texto y un «Más»; no hay iconos sin texto en escritorio.
- Given los datos de la cita, Then se leen como etiqueta + valor, sin pastillas (el estado es el único chip).
- Given una cita futura, Then «Antes» va primero y abierto, y no se piden resultados.
- Given una cita pasada sin resultado, Then aparece «¿Cómo terminó?» con «Se hizo» / «No asistió» dentro de «Después».
- Given móvil (390 px), Then todo es una columna y los objetivos táctiles miden ≥ 44 px.

## Acceptance criteria — revisión 2 (vigentes)
- Given escritorio (≥ 1024 px), Then hay tres columnas: datos, nota y «Siguientes pasos · N».
- Given la cabecera, Then muestra volver, el título, «Preguntar a la IA» y «Más»; los datos ya no están en la cabecera.
- Given una nota con secciones, Then sus chips llevan a cada sección y cada sección se abre y se cierra; cerrada dice «N puntos».
- Given 4 tareas sugeridas, Then «Agregar las 4 tareas» está junto a «Tareas · 4» y las crea.
- Given una cita pasada sin resultado, Then la columna de datos pregunta «¿Cómo terminó?» con «Se hizo» / «No asistió».
- Given una cita futura, Then la columna de datos ofrece «Escribir nota de preparación» y no pide resultados.
- Given modo oscuro, Then ninguna superficie queda blanca y los botones se distinguen de la tarjeta.
- Given móvil (390 px), Then todo es una columna y los objetivos táctiles miden ≥ 44 px.

## Points to clarify
- **confirmada por la dueña** — «Agregar las N tareas» agrega todas las tareas pendientes, incluidas las de fecha vencida.
  *Base:* el servidor acepta tareas vencidas. *Riesgo:* si prefiere excluirlas, se filtran.
- **sustituida en la revisión 2** — «Preguntar a la IA» estaba en «Más»; el diseño elegido la pone como acción principal.
- **confirmada por la dueña** — los botones usan el color del tema, no el azul fijo de la imagen.
- **suposición tomada** — el índice de la nota sale de los títulos de sección del propio markdown; una nota sin títulos se
  muestra con sus primeras líneas y «Leer nota completa».
- **decisión diferida** — editar antes de aceptar, selección parcial, contexto de la cita anterior.

## Revisions
- **2026-12-20 · revisión 2** — La dueña pidió «aplica un diseño parecido a esto en escritorio» con dos imágenes y eligió
  la de tres columnas (datos · nota · siguientes pasos). Respuestas: en cita futura la preparación va en la columna de
  datos; los botones siguen el color del tema. Sustituye la línea Antes · Reunión · Después y el riel en escritorio.
  Motivo implícito: la línea apilaba todo en una columna y obligaba a bajar para ver la nota y los pasos a la vez.

