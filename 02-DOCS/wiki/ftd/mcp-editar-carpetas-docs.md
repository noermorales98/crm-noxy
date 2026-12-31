---
author: Noeli
branch: main
status: in-progress
---
# MCP: editar /kb por carpetas y sincronizar un libro local

## Intent
Un libro vive en una carpeta local, con un `.md` por capítulo, y Claude lo edita ahí. Su carpeta en Docs debe ser una copia al día: se sube una vez y después se aplican solo los cambios. Además, poder editar varios documentos de una carpeta directamente en el CRM.

## Scope
- `sync_kb_folder` (de local al CRM): compara por huella SHA-256 sin enviar texto; luego se envían solo los capítulos nuevos o cambiados, enteros o por trozos. El servidor rechaza un texto que no sea idéntico al archivo.
- El título sale del `#` del archivo y el orden, de su nombre; las subcarpetas se crean. Hasta 200 archivos al comparar y 15 con texto por llamada.
- Si un capítulo se editó, borró o movió en el CRM, avisa y no lo pisa sin `overwrite`. Nunca borra documentos: informa de lo que solo está en el CRM.
- Tabla nueva `KbFileLink`: qué archivo local corresponde a cada documento, y cómo estaban la última vez que fueron iguales.
- `get_kb_folder` lee una carpeta y `edit_kb_folder` edita hasta 20 de sus documentos. El texto entero exige la versión leída; si algo de la petición no vale, no se escribe nada.
- Toda edición por MCP, también `update_kb_page`, deja el texto anterior en el historial.
- Fuera: traer al archivo local lo escrito en el CRM, sincronizar sin que Claude lo lance, imágenes, y dar edición a las claves de agente externo.

## Checklist
- [x] Cálculos — `src/lib/kb-sync.test.ts` y `src/lib/mcp/kb-folder.test.ts`.
- [x] Vida de un libro con cliente y servidor MCP reales contra un MySQL temporal (en memoria, no por HTTP).
- [x] Historial, conflictos, dos llamadas a la vez y aislamiento entre organizaciones.
- [x] El SQL de `prisma/sql/kb-file-links.up.sql` deja la base igual que el esquema.
- [x] Suite, tipos, lint, compilación y dos revisiones; fallos corregidos.
- [ ] Usarlo desde Claude contra producción con el libro de verdad. No ejecutado: hace falta desplegar.

## Evidence
- Suite: 2644 pasan, 0 fallan, 24 omitidas (de base de datos; pasadas aparte, 25/25). `tsc` y `eslint` limpios; `next build` termina bien.
- Recorridos MCP: libro 14/14, carpetas 9/9.
- Aviso sin corregir, ya existía en la web: la guarda final compara el texto en MySQL; si la base no distingue mayúsculas o acentos, un cambio simultáneo solo de eso se pisaría (queda en el historial).

- Verificación previa al commit (2026-12-30): todo lo anterior repetido sobre el código final. Tabla `KbFileLink` creada en producción (MariaDB 12.3) y comprobada: 7 columnas, clave en cascada, 0 filas.
- `npm audit` da avisos en dependencias que ya estaban; este cambio no añade ninguna.
- Las pruebas usan MySQL, no MariaDB: la sincronización no se ha ejecutado contra MariaDB.
- Deshacer: `git revert` del commit y, si se quiere, `prisma/sql/kb-file-links.down.sql` (los documentos se quedan).

## Next
1. Volver a conectar «Noxy CRM» en Claude. 2. Primera sincronización del libro.
