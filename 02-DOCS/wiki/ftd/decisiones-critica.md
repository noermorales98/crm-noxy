---
author: Noeli
branch: decisiones-critica
status: in-progress
---

# Decisiones de la crítica (F29, F36, F38, F39)

## Intent
Aplicar las decisiones que Noeli tomó el 2026-12-15 sobre los hallazgos de `/impeccable critique` que pedían su criterio.

## Scope
- F29 barra inferior del móvil, F36 papelera por fila, F38 asistente, F39 pestañas del menú lateral.
- Fuera: F22 (pipeline móvil como lista), F40 (temas), F45 (sombra y cristal).

## Checklist
- [x] F29 Barra móvil por defecto: Citas, Contenido, Correo (`DEFAULT_MOBILE_TAB_HREFS`). Sin permiso para alguno, se rellena con Pipeline, Tareas y Contactos para que siga habiendo tres. La elección guardada de cada persona se respeta.
- [x] F36 Papelera: «Eliminar» pasa a un menú «⋯» por fila en Contactos, Empresas, Proyectos, Tareas y Correo (en Correo, junto a «Archivar»). Sigue pidiendo confirmación. El botón «⋯» mide 44 px en táctil (36 px en escritorio) en toda la app.
- [x] F38 Asistente: el selector de modelo sale de la caja de texto y pasa a «Ajustes del asistente › Modelo»; el chat abierto adopta el cambio al momento. Sugerencias: 3 en vez de 6.
- [ ] F39 Nombre bajo los iconos de sección: con 12 px solo caben 3 de 5 nombres (columna de ~44 px; «Biblioteca» 59 px, «Contenido» 61 px, «Contenido e IA» 87 px). Pendiente de nombres cortos.

## Evidence
- `npm test`: 1430 pasan, 0 fallan (prueba de la barra móvil actualizada y ampliada con el relleno por permisos).
- Navegador (servidor del worktree en el puerto 3010):
  - /tasks a 449 px: 8 menús «⋯» de 44×44 con «Eliminar tarea»; ninguna papelera suelta.
  - /contacts 18, /companies 10, /projects 20 menús «⋯» (tabla y vista móvil); 0 papeleras; en Empresas siguen los 5 botones de correo de envío.
  - /emails: menú de fila con «Archivar» y «Eliminar correo»; sin desbordamiento.
  - Móvil 375 px sin preferencia guardada: Inicio · Citas · Contenido · Correo · Más.
  - /assistant/new: 3 sugerencias, sin nombre de modelo en la caja; Ajustes › Modelo muestra «Gemma 4 31B».

## Límites
- `ChatInput` y `AssistantNewExperience` siguen recibiendo `model`/`onModelChange` (el modelo se sigue enviando con cada mensaje); solo dejan de pintar el selector.

## Next
Elegir los nombres cortos de F39 y unir la rama a `main`.
