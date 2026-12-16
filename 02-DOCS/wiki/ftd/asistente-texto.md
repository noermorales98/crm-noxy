---
author: Noeli
branch: asistente-texto
status: done
---

# Texto del asistente (F4 de la crítica del 2026-12-15)

## Intent
La pantalla nueva del asistente seguía con el texto de una plantilla de diseño: «¿Qué tipo de referencias estás buscando?» y ejemplos como «Crea un efecto de cristal líquido». El asistente trabaja sobre el CRM, así que el texto debe hablar de deals, tareas, citas, correo y contenido.

## Scope
- `app/assistant/new/_components/assistant-new-copy.ts` y su prueba. Nada más.

## Checklist
- [x] Subtítulo: «Pregúntale a tu CRM o pídele que haga algo por ti.»
- [x] Etiqueta del campo: «Escribe una pregunta o una tarea para el asistente».
- [x] Pista: añade «Escribe / para ver las habilidades.» (el campo abre el menú de habilidades con «/»).
- [x] Ejemplos que se escriben solos en el campo: deals en seguimiento, tareas vencidas, citas de mañana, correo de seguimiento, contenido atrasado. Usan «deal», según el glosario de PRODUCT.md.
- [x] Se quitan claves sin uso: `cards`, `visualLabel` y el aviso legal «ChatBot» (ninguna pantalla las leía).
- [x] La prueba fija el texto nuevo y falla si vuelve «referencia», «ChatBot», «cristal» o «landing page».

## Evidence
- `node --test app/assistant/new/_components/assistant-new-copy.test.ts`: 2 pasan, 0 fallan.
- Ningún archivo de `app/` ni de `src/` lee las claves quitadas.
- No se vio en el navegador: el servidor de desarrollo corre desde la carpeta principal, no desde este worktree.

## Límites
- No cambia el nombre del modelo ni los 6 chips (F38, pendiente de decisión).

## Next
Unir la rama `asistente-texto` a `main` cuando la otra sesión termine, y mirarlo en /assistant/new.
