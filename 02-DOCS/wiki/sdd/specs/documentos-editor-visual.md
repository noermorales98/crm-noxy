---
type: spec
title: Spec — Documentos con editor visual
description: Qué y por qué del nuevo Documentos — editor tipo hoja, subir Markdown, carpetas, clientes, Reuniones y elementos visuales.
tags: [sdd, spec, documentos]
timestamp: 2026-12-26T09:00:00Z
topic: sdd
slug: documentos-editor-visual
status: approved
---

# Spec — Documentos con editor visual

> Slug: `documentos-editor-visual` · Status: approved (dueña, 2026-12-26) · Created: 2026-12-26
> Inherits: [constitution](../constitution.md)

## Problem & why
Escribir en Documentos es escribir símbolos en una caja de texto: `##`, `**`, `|`. El resultado se ve en otra vista. No se pueden subir archivos, y lo que se habla con un cliente queda en su cita, lejos de sus documentos. La dueña quiere dejar de necesitar Notion.

Crítica del estado actual (leída en el código el 2026-12-26; la app estaba apagada, no se recorrió en pantalla):
1. **Grave.** El editor muestra Markdown en letra de máquina. Quien no lo conoce no puede hacer una tabla.
2. **Grave.** No hay forma de subir un archivo ni de poner una imagen propia.
3. **Grave.** Borrar una carpeta manda todo lo de dentro al inicio de Documentos, aunque la carpeta estuviera dentro de otra. No se puede borrar el contenido.
4. **Importante.** La relación con un cliente existe, pero solo se crea desde el documento. Desde el cliente no se llega a sus documentos.
5. **Importante.** Las notas de las citas no pueden pasar a Documentos.
6. **Importante.** El asistente dibuja gráficos y Documentos no, aunque son la misma aplicación.
7. **Menor.** Un borrado solo se puede deshacer durante unos segundos.

## Cost of not building it
El equipo sigue pagando y manteniendo dos sitios, Notion y el CRM. Lo acordado con cada cliente queda repartido entre los dos.

## The cheapest alternative
Seguir en Notion y usar la conexión que ya existe. Cubre el editor, pero no une documentos, clientes y citas, que es la ventaja del CRM. Otra opción es arreglar solo subida, borrado y clientes sin tocar el editor: es la entrega 1 de esta spec y vale por sí sola.

## Goals
- Escribir un documento con formato sin ver ni conocer Markdown.
- Subir archivos Markdown y que cada uno acabe en una carpeta con sentido.
- Decidir qué pasa con el contenido al borrar una carpeta.
- Encontrar en un cliente todos sus documentos y sus reuniones.
- Explicar con gráficos, tablas, imágenes y diagramas dentro del documento.

## Entregas
1. **Orden:** subir Markdown, carpeta sugerida, borrar carpetas, papelera, documentos de cliente y Reuniones.
2. **Editor:** la hoja, la barra y el menú de insertar, con tablas e imágenes.
3. **Visual:** gráficos, recuadros y diagramas.
Cada entrega se puede usar sin la siguiente. Al terminar cada una se para y la dueña la prueba antes de seguir.

## Non-goals / out of scope
- Elegir tipo, tamaño o color de letra para una palabra: solo los estilos de Noxy.
- Pasar solas las reuniones a Documentos: siempre lo pide una persona.
- Escribir dos personas a la vez en el mismo documento y ver el cursor de la otra. Se mantiene el aviso de choque actual.
- Bases de datos como las de Notion (tablas con vistas, filtros y fórmulas).
- Cifras del CRM en vivo dentro de un documento: nadie las pidió y exigen reglas de permisos propias.
- Subir Word, PDF o el paquete de exportación de Notion.
- Saltos de página, márgenes, encabezados y pies como en Word.
- Mover solos documentos que ya existen: la sugerencia solo se aplica a lo que se sube o se crea.
- Traer a Documentos las notas de citas antiguas en bloque.

## Users & context
El equipo de Noxy, sobre todo en escritorio: propuestas, guiones, procesos y notas de clientes. Los clientes leen, comentan o editan por enlace compartido.

## What the user can do
Con permiso de Documentos:
- Subir uno o varios archivos `.md` con un botón o arrastrándolos, y cambiar la carpeta sugerida antes de aceptar.
- Al borrar una carpeta, elegir entre conservar o borrar lo de dentro.
- Abrir la papelera, recuperar lo borrado o eliminarlo del todo antes de plazo.
- Crear un documento desde un cliente y ver allí la lista de sus documentos.
- Escribir en la hoja, dar formato con la barra o con atajos, e insertar elementos con el menú o con `/`.

Con permiso de Documentos y de Citas:
- Guardar en la carpeta Reuniones una nota de la cita, venga de Granola, de Notion o escrita a mano. Sale un documento por nota. La descripción de la cita no es una nota.

## What result they get
Referencia: [boceto](assets/documentos-editor-visual/boceto.html), aprobado por la dueña el 2026-12-26. Muestra la hoja de edición, la subida, el borrado de una carpeta, la papelera, los documentos de un cliente y el botón de la cita.

## What it must respect
- El texto sigue siendo Markdown. De él dependen las sugerencias de clientes, el enlace compartido, el PDF, el envío a Notion, el historial, el asistente y las conexiones externas.
- Abrir un documento no lo cambia ni lo guarda. Lo que el editor no sepa mostrar se conserva tal cual.
- Siguen igual: guardado solo, borradores, aviso de choque, historial, sugerencias y «Deshacer».
- «Compartido» significa visible desde fuera por enlace propio, por una carpeta o por un proyecto público. Hoy el aviso no cuenta los proyectos públicos; debe contarlos.
- Meter algo en un sitio compartido se avisa antes, también al subir, al guardar una reunión y al recuperar de la papelera.
- Las notas privadas de Granola nunca pasan a Documentos.
- Cada organización solo ve lo suyo. 
- `DESIGN.md` rechaza los clones de Notion: se compite en utilidad, con el aspecto de Noxy.
- Lo que toque los enlaces públicos lo revisa una persona antes de darlo por terminado.

## How it proves it
- Una prueba automática por cada criterio de aceptación que no dependa de la pantalla.
- Una prueba de ida y vuelta: un juego de documentos con todos los formatos se abre y se guarda sin cambiar un carácter.
- Recorrido en el navegador a 1280 y 375 px, solo con teclado y con fallo de red. Las capturas quedan en el archivo de verificación, junto al boceto aprobado.

## Behaviour
- **Subir:** si el archivo empieza con un título principal, ese título pasa a ser el nombre del documento y se quita del texto. Si no, se usa el nombre del archivo. El resto queda idéntico. Hasta 20 archivos por tanda y 1 MB cada uno. Los que no son Markdown, están vacíos o pasan del tope se rechazan uno a uno con su motivo, y los demás siguen.
- **Carpeta sugerida:** se propone por el cliente que nombra el texto y por su parecido con lo que ya hay en cada carpeta. Siempre dice por qué. Sin una candidata clara, o con dos clientes empatados, no inventa: propone el inicio. Nunca mueve nada sin que la persona acepte.
- **Borrar conservando:** lo de dentro sube al sitio donde estaba la carpeta, en el mismo orden.
- **Borrar todo:** la ventana dice cuántos documentos y carpetas se van y cuántos están compartidos. La opción marcada al abrir es conservar.
- **Papelera:** todo lo borrado pasa a ella 30 días y después se elimina solo. Mientras está allí no sale en listas, búsqueda, clientes, asistente, conexiones externas, enlaces compartidos ni proyectos públicos, y no se envía a Notion. La copia que ya estuviera en Notion se queda. Una carpeta borrada con su contenido se recupera entera. Si su sitio ya no existe, vuelve al inicio. Recuperar no reactiva un enlace compartido: hay que activarlo de nuevo. «Deshacer», en los primeros segundos, sí lo devuelve todo, también el enlace.
- **Borrar desde el asistente o una conexión externa:** también va a la papelera, y conserva lo de dentro.
- **Cliente:** crear un documento desde un cliente lo deja ya relacionado con él.
- **Reuniones:** la carpeta se crea la primera vez que hace falta. Si se renombra o se mueve, se sigue usando; si está en la papelera, se crea otra. El documento enlaza a su cita y queda relacionado con el cliente cuando el contacto o la empresa de la cita llevan a uno solo. La misma nota no se guarda dos veces: se abre la que ya existe o, si está en la papelera, se ofrece recuperarla. Antes de guardar se dice que lo verá todo el que tenga acceso a Documentos y, si el envío automático a Notion está activo, que también irá allí.
- **Editor:** el formato se ve mientras se escribe. Pegar desde Google Docs, Word o Notion conserva títulos, listas, tablas y enlaces. En el teléfono la hoja ocupa todo el ancho.
- **Imagen:** PNG, JPG, WebP o GIF de hasta 4 MB. La ve quien puede ver el documento, y se elimina con él al salir de la papelera.
- **Gráfico:** se rellena una tabla pequeña y se elige barras, líneas o dona. Un dato que no es número se señala en su celda.
- **Fallos:** si algo no se sube o no se guarda, se dice y se puede reintentar sin perder lo escrito.

## Acceptance criteria
- Given un archivo `.md` con título, listas y tabla, When se sube, Then existe un documento con ese título, y el resto del texto es idéntico al del archivo.
- Given tres archivos y uno no válido, When se suben, Then se crean dos y el tercero muestra su motivo.
- Given un archivo que nombra a un cliente con carpeta, When se elige, Then se sugiere esa carpeta con su motivo y se puede cambiar.
- Given un archivo sin parecido claro, When se elige, Then no se sugiere ninguna carpeta y el destino es el inicio.
- Given un juego de ejemplos con su carpeta esperada (un cliente, dos clientes, ninguno y parecido por tema), When se piden sugerencias, Then todas coinciden con la esperada.
- Given un documento visible en un proyecto público, When se borra, Then deja de verse y de abrirse allí.
- Given una carpeta ligada a un proyecto público, When se mete algo en ella, Then se avisa antes de que se verá desde fuera.
- Given una carpeta dentro de otra, When se borra conservando, Then su contenido queda en la carpeta que la contenía.
- Given una carpeta con documentos y subcarpetas, When se borra con lo de dentro, Then no queda ninguno en las listas ni en la búsqueda, y sus enlaces compartidos dejan de abrir.
- Given un borrado recién hecho, When se pulsa «Deshacer», Then todo vuelve a su sitio, con sus enlaces compartidos.
- Given una carpeta borrada con su contenido hace menos de 30 días, When se recupera, Then vuelve con todo lo que tenía, y sus enlaces compartidos siguen apagados.
- Given algo borrado hace más de 30 días, When pasa la limpieza, Then ya no está en la papelera.
- Given la papelera, When se elige eliminar del todo, Then se pide confirmación y dice que no se puede recuperar.
- Given un cliente, When se crea un documento desde él, Then aparece en la lista de documentos de ese cliente.
- Given una cita con resumen, When se guarda en Documentos, Then hay un documento en Reuniones que enlaza a la cita y no contiene notas privadas.
- Given esa nota ya guardada, When se intenta otra vez, Then se abre el documento existente.
- Given esa nota con su documento en la papelera, When se intenta otra vez, Then se ofrece recuperarlo.
- Given una persona sin permiso de Citas, When abre un documento, Then no ve la acción de guardar reuniones.
- Given cualquier documento actual, When se abre y se cierra sin escribir, Then su texto y su fecha no cambian.
- Given un documento con algo que el editor no reconoce, When se edita otro párrafo, Then esa parte queda idéntica.
- Given la hoja, When se aplica negrita, título, lista, tabla o enlace, Then se ve con formato y sin símbolos.
- Given un documento con un gráfico, When se lee por enlace compartido o se baja en PDF, Then el gráfico se ve.
- Given un documento con una imagen subida, When se lee por enlace o se baja en PDF, Then se ve; When se apaga el enlace, Then la imagen deja de abrirse desde fuera.
- Given un recuadro o un diagrama, When se lee en el CRM, por enlace o en PDF, Then se ve dibujado y no como código.
- Given 375 px de ancho, When se edita, Then no hay desplazamiento horizontal y la barra se alcanza.

## Points to clarify
- **suposición tomada** — «Cliente» es la ficha de Clientes. *Base:* Documentos ya se relaciona con ella. *Riesgo:* si también son las marcas de Contenido, hay que añadirlas.
- **suposición tomada** — el documento de una reunión es una copia: editarlo no cambia la cita. *Base:* así la nota original no se toca. *Riesgo:* si la nota cambia después, el documento no se entera.
- **suposición tomada** — quien tiene Documentos pero no Citas puede leer las reuniones guardadas. *Base:* no existen permisos por carpeta, y se avisa al guardar. *Riesgo:* si no se acepta, hacen falta permisos por carpeta, que es otro alcance.
- **suposición tomada** — los topes: 20 archivos, 1 MB por archivo y 4 MB por imagen. *Base:* sobran para texto. *Riesgo:* fotos grandes se rechazan.
- **decisión diferida** — cifras del CRM en vivo dentro de un documento.
- **decisión diferida** — subir Word, PDF y exportaciones de Notion.
- **área no formulable** — tablas con vistas, como las de Notion.

## Clarifications
2026-12-26, respuestas de la dueña:
- Formato: solo estilos de Noxy. El texto sigue siendo Markdown.
- Reuniones: con un botón en la cita.
- Borrado: papelera de 30 días.
- Ritmo: parar en cada entrega.

2026-12-26, revisión independiente: 8 huecos, todos cerrados arriba. Los principales eran los proyectos públicos, quién lee las reuniones guardadas y las reglas de la papelera. Las cifras del CRM en vivo salieron del alcance.
