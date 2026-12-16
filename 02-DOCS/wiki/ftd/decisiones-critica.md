---
author: Noeli
branch: decisiones-critica
status: done
---

# Decisiones de la crítica (F22, F29, F36, F38, F39, F40, F45)

## Intent
Aplicar las decisiones que Noeli tomó el 2026-12-15 sobre los hallazgos de `/impeccable critique` que pedían su criterio.

## Scope
- F29 barra inferior del móvil, F36 papelera por fila, F38 asistente, F39 pestañas del menú lateral (2026-12-15).
- F22 pipeline móvil como lista, F40 temas, F45 sombra y cristal (2026-12-16).

## Checklist
- [x] F29 Barra móvil por defecto: Citas, Contenido, Correo (`DEFAULT_MOBILE_TAB_HREFS`). Sin permiso para alguno, se rellena con Pipeline, Tareas y Contactos para que siga habiendo tres. La elección guardada de cada persona se respeta.
- [x] F36 Papelera: «Eliminar» pasa a un menú «⋯» por fila en Contactos, Empresas, Proyectos, Tareas y Correo (en Correo, junto a «Archivar»). Sigue pidiendo confirmación. El botón «⋯» mide 44 px en táctil (36 px en escritorio) en toda la app.
- [x] F38 Asistente: el selector de modelo sale de la caja de texto y pasa a «Ajustes del asistente › Modelo»; el chat abierto adopta el cambio al momento. Sugerencias: 3 en vez de 6.
- [x] F39 Nombre corto bajo cada icono de sección: Trabajo · Ventas · Correo · Docs · IA (12 px). Los nombres completos no cabían («Biblioteca» 59 px, «Contenido e IA» 87 px en columnas de ~44 px); siguen en el rótulo de la sección, el tooltip y `aria-label`. Pestañas de 40–44×48 px; el riel contraído sigue solo con iconos. Prueba de contrato actualizada.
  - 2026-12-16, cambio de la dueña: se quitan los nombres de debajo. Las pestañas vuelven a ser solo iconos y el nombre completo sale en una etiqueta flotante (Obsidiana, 12px) 6px debajo del icono, centrada, al pasar el cursor (solo ratón) o al enfocar con el teclado; con la barra contraída sigue saliendo a la derecha. Sin `title` nativo, para no mostrar dos etiquetas. Comprobado a 1280px: «Biblioteca» centrada; «Contenido e IA» cabe en pantalla; se oculta al salir y al perder el foco; las pestañas miden 44×44px.
- [x] F22 Pipeline en móvil y tableta: abre en lista por etapa (fila de 56px con título, empresa · contacto, valor y «Necesita atención»; «+» de 44px por etapa; etapas vacías en una línea al final). Selector «Lista / Tablero» (se recuerda en el navegador). En escritorio, siempre el tablero.
- [x] F40 Temas: DESIGN.md documenta los 18 temas que existen (la crítica decía 20; el código tiene 18) y su versión oscura calculada.
- [x] F45 Sombra y cristal: «Nuevo correo» pasa a plano con borde; la barra inferior móvil (y su copia en la vista previa de la portada) pasa a opaca con borde, sin cristal ni sombra. Pruebas de contrato actualizadas; DESIGN.md y su registro de enmiendas al día.

## Evidence
- `npm test`: 1430 pasan, 0 fallan (prueba de la barra móvil actualizada y ampliada con el relleno por permisos).
- Navegador (servidor del worktree en el puerto 3010):
  - /tasks a 449 px: 8 menús «⋯» de 44×44 con «Eliminar tarea»; ninguna papelera suelta.
  - /contacts 18, /companies 10, /projects 20 menús «⋯» (tabla y vista móvil); 0 papeleras; en Empresas siguen los 5 botones de correo de envío.
  - /emails: menú de fila con «Archivar» y «Eliminar correo»; sin desbordamiento.
  - Móvil 375 px sin preferencia guardada: Inicio · Citas · Contenido · Correo · Más.
  - Menú lateral a 1280 px: las 5 pestañas de 40–44×48 px, nombres a 12 px que caben; unos 5 px entre «Trabajo», «Ventas» y «Correo» (límite de una barra de 240 px).
  - /assistant/new: 3 sugerencias, sin nombre de modelo en la caja; Ajustes › Modelo muestra «Gemma 4 31B».

- 2026-12-16: `npm test` 1430 pasan, 0 fallan; `tsc` sin errores en `app/pipeline/page.tsx`.
- Navegador 2026-12-16 (puerto 3000):
  - /pipeline a 375px sin preferencia guardada: abre en lista; 4 etapas con deals («Cotizado · 4», «Entrevista · 1», «Manuscrito · 1», «Revisión · 1»), 7 filas de 58px, «+» de 44px, las 8 etapas vacías en una línea; tablero oculto; sin desbordamiento.
  - «Tablero» muestra el tablero y se mantiene tras recargar. A 1280px con «Lista» guardada: tablero visible, sin lista ni selector.
  - Barra inferior: fondo blanco opaco, `backdrop-filter: none`, `box-shadow: none`.
  - «Nuevo correo» a 1280px: `box-shadow: none`, borde de 1px `rgb(215,218,225)`. Consola sin errores de la app.

## Límites
- `ChatInput` y `AssistantNewExperience` siguen recibiendo `model`/`onModelChange` (el modelo se sigue enviando con cada mensaje); solo dejan de pintar el selector.

## Next
Nada pendiente de la crítica.
