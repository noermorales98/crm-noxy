---
author: Noeli
branch: kb-graves
status: done
merged: 2026-12-25
merged_by: Noeli
---

# Docs: los siete avisos graves de la segunda crítica (22/40)

## Intención
La segunda crítica de `/kb` dejó 47 avisos, siete de ellos graves (P1). La dueña pidió solucionar esos siete.

## Alcance
- **F1. Mover a una carpeta compartida**: pregunta antes («Mover y compartir»), también al arrastrar. Si no se puede comprobar, no mueve. Crear dentro de una carpeta compartida avisa.
- **F2 y F4. Sugerencias en su sitio**: la selección se guarda con su posición exacta. Vale con palabras repetidas, negritas, enlaces y varias líneas. Si un cambio rompería una tabla o un bloque de código, se dice antes de enviar.
- **F3. Aplicar varias seguidas**: al aplicar una, las demás se recolocan. También cuando el equipo edita a mano (`src/lib/kb-anchor-rebase.ts`). Si no está claro a qué frase va, no se aplica.
- **F5. Dejar una nota sin ratón**: botón «Dejar nota» al seleccionar con ratón, dedo o teclado, y «Nota sobre todo el documento».
- **F6. Subcarpetas compartidas**: se ven abiertas, con sus páginas.
- **F7. Avisar al equipo**: aviso en la campana y «N sugerencias por revisar» en la lista.

## Tareas
- [x] Los siete avisos
- [x] Primera revisión independiente: 11 fallos (3 graves), corregidos
- [x] Segunda revisión independiente: 9 fallos y 3 carreras; corregidos todos menos el que está en Límites
- [x] Comprobar en el navegador, a 1280 y 390 px
- [x] Arreglar el arrastre a carpetas en el árbol lateral (anterior a este trabajo)
- [ ] Probar guardar y aplicar contra una base de datos de prueba

## Evidencia
- Tipos, estilo y 2212 pruebas en verde. Compilación de producción en verde.
- Textos al azar: el texto final es el esperado en todos los cambios aplicados, sueltos y en tandas de tres.
- Ediciones a mano al azar, de una en una: 280.000 posiciones y ninguna acaba en otra frase.
- El bloqueo de la página al guardar es una consulta válida en `noxy_local` (probado sin tocar datos).

- En pantalla (2026-12-25), con datos inventados en memoria y las funciones reales de sugerencias: los siete arreglos funcionan. Seis sugerencias aplicadas seguidas tras editar a mano: cada una en su sitio, con negrita, enlace, lista y tabla intactos. Seis notas, un solo aviso en la campana.
- La prueba encontró dos fallos, corregidos: el motivo de «no se envió» quedaba tapado por la ventana (ahora sale dentro), y en el teléfono la cabecera del visor tapaba los avisos.
- Arrastre en el árbol: la librería no admite listas anidadas y siempre elegía la de fuera. Ahora el árbol es una sola lista y el destino se calcula en `src/lib/kb-tree-dnd.ts` (7 pruebas y árboles al azar). Soltar sobre una carpeta mete dentro; soltar entre filas coloca ahí. La fila que se arrastra dice a dónde va. Probado con ratón, teclado y toque simulado, con fallo del servidor y «Reintentar».
- Al probarlo salió otro fallo, corregido: si la lista cambiaba entre soltar y mover, el árbol quitaba de la vista otra página.

## Límites
- En el teléfono el árbol no se muestra: allí se mueve con el menú.
- El arrastre lo revisó solo quien lo escribió, sin revisión independiente.
- **Sin probar**: un teléfono de verdad y las escrituras en la base.
- Las sugerencias anteriores a este cambio sobre una palabra repetida pueden seguir señalando la primera. No se puede saber cuáles.
- Si en un mismo guardado se borra una línea y se escribe otra casi igual en su sitio, se trata como la misma línea editada.
- Escribir una palabra al inicio de una línea puede quitar el enlace o la negrita de la palabra siguiente (17 de 7.146 casos al azar).
- Las páginas muy cargadas (tablas de miles de celdas, listas de más de 6.000 puntos) solo admiten notas, no cambios.
- El número de sugerencias de una carpeta no suma las de sus páginas.

## Siguiente paso
Fusionado en `main` local el 2026-12-25 (1ab40d4), sin subir. Comprobado en pantalla, también el arrastre. Falta que una persona revise `app/api/public/kb/**` y desplegar cuando se pida. Quedan los otros 40 avisos de la segunda crítica.
