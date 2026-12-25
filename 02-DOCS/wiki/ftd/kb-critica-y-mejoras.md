---
author: Noeli
branch: kb-critica
status: done
merged: 2026-12-25
merged_by: Noeli
---

# Docs: crítica con Impeccable (18/40) y mejoras

## Intención
La crítica de `/kb` dejó 54 avisos (2 P0, 13 P1, 24 P2, 15 P3). La dueña pidió solucionarlos todos.

## Alcance
- **No perder texto (F2, F7, F48)**: abrir una página ya no la guarda. Cada guardado lleva la huella del texto que sustituye; si otra persona lo cambió, se para y se pregunta. Un borrador viejo de este equipo nunca pisa el servidor sin preguntar.
- **Editar en el teléfono (F1, F24)**: botón «Editar / Listo» y barra de formato a la vista. Una página vacía se abre ya para escribir (F3).
- **Compartir (F4, F5, F6, F10, F11, F47)**: se ve qué está compartido y desde dónde. «Lista» es solo una marca del equipo y no publica nada.
- **Errores (F8, F9, F12)**: cada fallo se dice con «Reintentar». «No existe» y «no se pudo abrir» son pantallas distintas.
- **Borrar (F13)**: un solo diálogo y 7 segundos para «Deshacer»; lo de dentro de una carpeta pasa al inicio de Docs.
- **Inicio y búsqueda (F18, F19, F40, F52)**: carpetas o todo, orden, búsqueda dentro del texto con el trozo encontrado, y `/kb?q=` desde el buscador general.
- **Editor (F20, F22, F23, F28, F29, F49, F51)**: título de varias líneas, atajos, vista dividida en escritorio y Tab que sale del texto.
- **Historial, sugerencias, relaciones e IA (F15, F30, F32, F50)**: versiones agrupadas por sesión y autor, vista previa antes de restaurar.
- **Lectura (F14, F25, F26, F27, F41)**: tablas que se deslizan, iconos `icon:` que vuelven a verse, viñetas y casillas correctas, y los temas con contraste de 4.5:1 o más.
- **Vista del cliente (F34)**: estado de guardado, choque entre personas, errores con reintento, notas con botones de 44 px. Lo editado desde un enlace también queda en el historial.

## Tareas
- [x] Los 54 avisos
- [x] Pruebas de borradores, huella, lista, formatos, historial y contraste
- [x] Revisión independiente: 8 fallos encontrados y corregidos (uno grave: texto escrito durante un choque)

## Evidencia
- Tipos, estilo, compilación y 2194 pruebas en verde.
- Navegador a 1280, 1060 y 390 px con páginas inventadas en memoria: abrir no guarda, borrador, choque, fallo con reintento, dos borrados con «Deshacer», compartir, historial, sugerencias y vista del cliente.
- Lecturas reales de la base local: lista, página, historial y búsqueda responden bien; la clave del enlace no sale.
- **Sin probar**: guardar, borrar y compartir contra la base real, la descarga del PDF, la IA, Notion y un teléfono de verdad.

## Límites
- El editor sigue siendo texto con formato Markdown; no hay editor visual nuevo.
- La vista de un enlace compartido lleva sesión anónima: el historial no dice quién editó desde ahí.
- Empresas y tipos de cita no tienen página propia: la relación lleva a su lista.

## Siguiente paso
Fusionado en `main` local el 2026-12-25, sin subir. Falta que una persona revise `app/api/public/kb/**` y desplegar cuando se pida.
