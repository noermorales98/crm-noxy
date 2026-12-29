---
type: spec
title: Spec — Lector con voz y presentación en Documentos
description: Qué y por qué del lector de Documentos — voz, presentación a pantalla completa, elegir desde dónde leer, y notas o cambios en pausa.
tags: [sdd, spec, documentos, voz]
timestamp: 2026-12-29T09:00:00Z
topic: sdd
slug: lector-voz-presentacion
status: approved
---

# Spec — Lector con voz y presentación en Documentos

> Slug: `lector-voz-presentacion` · Status: approved (dueña, 2026-12-29) · Created: 2026-12-29
> Inherits: [constitution](../constitution.md)

## Problem & why
La dueña revisa documentos con clientes por videollamada. Hoy comparte la página tal cual: letra pequeña, texto entero a la vista y ella leyendo en voz alta. El cliente se pierde, y sus correcciones se apuntan aparte o se quedan sin apuntar.

## Cost of not building it
Cada revisión sigue dependiendo de que una persona lea en voz alta y apunte a la vez. No hay medida de cuánto tiempo cuesta ni de cuántas correcciones se pierden.

## The cheapest alternative
La función del sistema que lee el texto seleccionado. Lee, pero no agranda el texto, no sigue la lectura en pantalla, no conoce las partes del documento y no permite anotar en el punto donde se paró.

## Goals
- El cliente sigue el documento con la vista y el oído a la vez, sin buscar por dónde va.
- Una corrección se apunta o se aplica en el momento, sin salir de la presentación.
- Un texto largo, como un libro, se puede leer por partes y retomar.

## Non-goals / out of scope
- Subir libros en EPUB, PDF o Word. Se lee lo que ya está en Documentos.
- Servicios de voz de pago o con cuenta, y clonar una voz.
- Descargar el audio o grabar la presentación.
- Que el cliente use el lector desde su enlace compartido: lo ve por la pantalla compartida.
- Que el cliente escriba a distancia dentro de la presentación.
- Dictar notas por voz, traducir o resumir el texto.
- Diapositivas con diseño propio, plantillas o transiciones.

## Users & context
El equipo de Noxy, en escritorio y en videollamada. El cliente mira y escucha; no toca nada. También sirve para escuchar un documento a solas.

## What the user can do
Con permiso de Documentos, en cualquier documento con texto:
- Pulsar «Escuchar» y oírlo desde el principio, desde una parte, desde una frase o desde el texto seleccionado.
- Pasar a «Presentar» y verlo a pantalla completa, con el texto en grande.
- Pausar, seguir, ir a la frase anterior o siguiente, cambiar de parte, de voz, de velocidad y de tamaño de letra.
- En pausa, dejar una nota sobre la frase actual o cambiar su texto, y seguir desde ahí.
- En una carpeta, leer sus documentos seguidos: cada documento es una parte, como los capítulos de un libro.

## What result they get
Referencia: [boceto](assets/lector-voz-presentacion/boceto.html), aprobado por la dueña el 2026-12-29. Se abre en el navegador y habla. Muestra la presentación, la lista de partes, los mandos y el panel de notas y cambios.

## What it must respect
- El texto sigue siendo Markdown, y un cambio toca solo la frase cambiada ([documentos-editor-visual](documentos-editor-visual.md)).
- Siguen igual: guardado solo, borradores, aviso de choque, historial y «Deshacer».
- Las notas usan la revisión de sugerencias que ya existe. No se crea otra lista.
- Leer no cambia el documento ni su fecha.
- Al compartir pantalla no se ve nada interno del CRM: ni la barra lateral, ni avisos, ni notas de otras personas.
- Cada organización solo lee y anota lo suyo.
- El texto en pantalla usa los estilos de Noxy y cumple contraste AA. Con «reducir movimiento», aparece sin animación.

## How it proves it
- Una prueba automática por cada criterio que no dependa de la pantalla o del sonido.
- Recorrido en el navegador a 1280 y 375 px y solo con teclado, con capturas junto al boceto aprobado.
- La dueña confirma dos cosas que una prueba no puede oír: que la voz le vale y que se oye al otro lado de una videollamada.

## Behaviour
- **Qué se lee:** títulos, párrafos, listas, citas y recuadros, sin decir símbolos ni direcciones de enlaces. Una tabla se lee por filas. Las imágenes, los gráficos y los diagramas se muestran; de ellos se lee su título o descripción, si tienen. El código se muestra y no se lee.
- **Partes:** salen de los títulos. Sin títulos, el documento es una sola parte. En una carpeta, las partes son sus documentos, en el orden de la carpeta.
- **Aparición:** todo el texto se ve en grande y en gris; la frase que suena pasa a negro. Si la voz lo permite, se marca la palabra que suena; si no, se marca la frase.
- **Pausa:** la frase se queda en pantalla. Al seguir, se repite desde su principio.
- **Voz:** se ofrecen las voces en español del navegador, con la más natural conocida primero. La elección, la velocidad y el tamaño se recuerdan en ese equipo. Si el texto se enviaría a un servicio del navegador, la voz lo indica.
- **Nota:** queda ligada a la frase y al nombre de quien la escribe, y aparece en la revisión de sugerencias.
- **Cambio:** se escribe la frase nueva y se aplica al documento. La lectura sigue con el texto nuevo. Si el cambio rompería el formato, se dice y se ofrece dejarlo como nota.
- **Retomar:** al volver a un documento, se ofrece seguir donde se dejó en ese equipo.
- **Mientras se presenta:** el equipo no se duerme, si el navegador lo permite. Los mandos se ocultan tras unos segundos sin mover el ratón, y nunca en pausa.
- **Fallos:** sin voces en español, se avisa y se puede presentar pasando las frases a mano. Si no se guarda una nota o un cambio, se dice y no se pierde lo escrito. Si la pantalla completa no está permitida, la presentación ocupa la ventana.

## Acceptance criteria
- Given un documento con texto, When se pulsa «Escuchar», Then se marca la primera frase y espera en pausa; When se pulsa «Leer», Then suena desde ella.
- Given un documento vacío, When se abre, Then «Escuchar» no está disponible.
- Given un documento con títulos, When se abre la lista de partes, Then hay una por título, y al elegir una la lectura empieza allí.
- Given un texto seleccionado, When se elige leer desde aquí, Then la lectura empieza en esa frase.
- Given una carpeta con tres documentos, When se lee, Then suenan los tres en su orden y cada uno es una parte.
- Given un texto con negritas, enlaces y listas, When se lee, Then no se dice ningún símbolo ni dirección.
- Given la presentación, When se abre, Then se ve todo el texto en grande y en gris; When empieza una frase, Then esa se ve en negro y las demás en gris.
- Given la presentación, When se pulsa «Corregir» o la frase en negro, Then se escribe sobre la propia frase, sin panel aparte.
- Given la presentación, When se hace doble clic en una palabra, Then se abre el documento para escribir, con esa palabra elegida; When se hace clic derecho, Then sale un menú: leer desde aquí, corregir esta frase o editar en el documento. Con el teclado: «Corregir» y «Abrir en el documento».
- Given la presentación, When se comparte la pantalla, Then no se ven la barra lateral, los avisos ni las notas de otras personas.
- Given la lectura en marcha, When se pulsa espacio, Then se para y la frase sigue en pantalla; When se pulsa otra vez, Then se repite esa frase y sigue.
- Given la lectura en pausa, When se guarda una nota, Then aparece en la revisión de sugerencias ligada a esa frase.
- Given la lectura en pausa, When se cambia la frase, Then el documento tiene el texto nuevo, el resto queda idéntico y la lectura sigue con él.
- Given un cambio aplicado, When se abre el historial, Then se puede volver al texto anterior.
- Given un fallo de red al guardar una nota, When se avisa, Then el texto escrito sigue ahí y se puede reintentar.
- Given un equipo sin voces en español, When se abre el lector, Then se avisa y se puede avanzar a mano.
- Given una lectura a medias, When se vuelve al documento en el mismo equipo, Then se ofrece seguir desde esa frase.
- Given la presentación, When se usa solo el teclado, Then se alcanzan todos los mandos y Escape la cierra.
- Given 375 px de ancho, When se escucha o se presenta, Then no hay desplazamiento horizontal.
- Given un documento de 500.000 letras, When se abre el lector, Then empieza a leer sin bloquear la página.

## Points to clarify
- **suposición tomada** — la voz se oye en la videollamada. *Base:* la dueña lo probó con el boceto el 2026-12-29 y se oye.
- **suposición tomada** — la voz instalada es bastante natural. *Base:* la dueña la escuchó el 2026-12-29 y le vale.
- **suposición tomada** — al seguir tras una pausa se repite la frase entera. *Base:* el cliente recupera el hilo y evita cortes. *Riesgo:* frases muy largas se repiten.
- **suposición tomada** — el punto donde se dejó se guarda en el equipo, no en la cuenta. *Riesgo:* no se retoma desde otro equipo.
- **decisión diferida** — subir libros en EPUB o PDF.
- **decisión diferida** — una voz de servicio, si la del navegador no basta.

## Clarifications
2026-12-29, respuestas de la dueña:
- Voz → la incluida en el navegador, tras ver opciones de pago y gratuitas con límite. Es gratis y no necesita cuenta. Se le avisó del riesgo de que el cliente no la oiga.
- Libros → solo lo que ya está en Documentos.
- Ritmo → aprueba la especificación; después, plan, código y pruebas seguidos.
- 2026-12-29 — Tras ver la primera versión, la dueña pide: todo el texto a la vista, en gris, y en negro lo que se lee; corregir en el momento sobre la frase; doble clic o clic derecho para ir a esa palabra en el documento. Sustituye a «las siguientes no se ven» y al panel lateral de corregir del boceto.
- 2026-12-29 — La dueña pide que «Escuchar» no empiece a sonar solo: abre en pausa.
- 2026-12-29 — La dueña pide un menú en el clic derecho, para que no vaya directamente al documento. El doble clic sigue yendo.
