---
author: Noeli
branch: main
status: done
---

# Encabezado de página en el móvil

## Intent
Un encabezado minimalista y entendible en el móvil: una sola fila con título, número y acciones. Antes repetía el título y el número, el subtítulo ocupaba dos líneas y el botón principal era largo.

## Scope
- `src/components/ui/PageHeader.tsx`: prop `subtitleOnMobile`; sin ella, el subtítulo se oculta por debajo de 640px.
- `src/components/ui/ShortLabel.tsx` (nuevo): «Agregar empresa» se ve «Agregar» en el móvil; el sustantivo queda para el lector de pantalla.
- Botones del encabezado: Empresas, Contactos, Pipeline, Tareas, Citas, Entregas, Cotizaciones, Formularios, Campañas, Suscripciones, Tipos de cita, Docs, Modelos de IA, Clientes de contenido, Social Hub. Empresas, Contactos y Tareas ganan el «+».
- Fuera: el escritorio (sin cambios).

## Checklist
- [x] Subtítulo oculto en el móvil en las pantallas donde solo describe o repite el número.
- [x] Subtítulo visible en el móvil donde da datos: Pipeline, Suscripciones, Tareas, Citas, Inicio, Contenido, y fichas de deal, cotización, entrega y registro.
- [x] Botón principal corto con «+» en el móvil; nombre accesible completo.

## Evidence
- 375px: /companies, /contacts, /projects, /cotizaciones, /kb, /settings/ai-models y /availability con encabezado de 56px (Empresas antes ~82px); ninguna pantalla desborda en 15 rutas revisadas.
- 375px: subtítulo visible en /pipeline («7 deals en proceso · 1 necesita atención»), /tasks, /appointments, /pipeline/clientes, / y /contenido; oculto en /contacts y /forms.
- 1280px: /companies, /cotizaciones y /forms con subtítulo y etiquetas completas («Agregar empresa», «Nueva cotización», «Crear formulario»).
- `npm test`: 1430 pasan, 0 fallan. `tsc` sin errores nuevos.

## Next
Nada pendiente.
