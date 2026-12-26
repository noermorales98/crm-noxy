---
author: Noeli
branch: main
status: in-progress
---
# Encender o apagar la sincronización del proyecto desde Ajustes

## Intent
El arnés de desarrollo subía solo `02-DOCS/wiki` y `01-TOOLS` a la rama `rsc/knowledge`, y el repositorio es público. Está apagado. Hace falta poder cambiarlo sin usar la terminal.

## Scope
- Interruptor en Ajustes → Integraciones, «Documentación del proyecto en GitHub».
- Solo aparece con el CRM abierto en desarrollo y para la dueña: cambia archivos del equipo. En la web publicada no existe.
- Encender pide confirmación y avisa de que, si el repositorio es público, cualquiera podrá leerlo.
- Hace lo mismo que `rsc knowledge-sync on|off`: `.rsc/.no-knowledge-sync` y `optOuts` de `.rsc.json`.
- Fuera: borrar lo ya subido.

## Checklist
- [x] Apagar y encender deja `.rsc.json` como estaba; si está roto, no enciende — `src/lib/project-sync.test.ts`
- [x] En el 3000: la dueña lo ve; un miembro recibe 403; un dato malo, 400
- [x] En el 3000: encender pregunta, y al cancelar sigue apagado; se lee bien a 375 px
- [ ] Encenderlo de verdad en pantalla: no se probó para no publicar documentos. El paso está probado en una carpeta temporal.

## Next
Que Noeli lo pruebe en su equipo.
