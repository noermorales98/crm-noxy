---
author: Noeli
branch: kb-subir-carpetas
status: done
---
# Docs: subir carpetas de archivos Markdown

## Intent
Subir una carpeta entera con sus `.md`, en orden alfabético, y revisar los nombres antes de crear nada. Cada documento debe llamarse como el título que tiene dentro, no como su archivo.

## Scope
- Dentro: elegir o arrastrar una carpeta; se crea la misma estructura de carpetas y subcarpetas; orden alfabético por nombre de archivo (el 2 antes que el 10); nombre editable de documentos y carpetas; quitar archivos de la lista.
- Título, por este orden: `#` del principio, `title:` de la cabecera YAML, primer `#`, primer encabezado de otro nivel y, si no hay ninguno, el nombre del archivo con formato (`guion-video-07` → «Guion video 07»).
- Topes: 20 archivos sueltos (como antes) y 200 en una carpeta, de 1 MB cada uno.
- Fuera: imágenes y otros archivos de la carpeta, y convertir los enlaces relativos entre `.md`.

## Checklist
- [x] Títulos, orden y filtrado — `kb-upload.test.ts`.
- [x] Carpeta soltada, revisión y nombres editables — ventana real en DOM simulado contra servidor y base temporales.
- [ ] Aspecto y selector nativo de carpetas — navegador. No ejecutado: el panel no abrió localhost.
- [x] Si algo falla a mitad, reintentar sigue donde se quedó, sin duplicar ni desordenar.
- [x] Suite, tipos, lint, compilación y revisor.

## Evidence
- `kb-upload.test.ts` 12/12; suite completa: 2631 pasan, 0 fallan, 24 omitidas. Lint sin errores. `next build` termina bien.
- Carpeta de prueba con 6 `.md`, una subcarpeta, `.obsidian` y una imagen: 6 documentos con su título interior, en orden (01, 02-cierre, 2, 10, notas), con carpeta y documento renombrados antes de subir.
- Dos cortes simulados con la respuesta perdida (al crear la carpeta y al crear un documento): al reintentar no hubo duplicados ni cambió el orden.
- Revisor (nivel 1): 2 fallos medios y 5 leves. Corregidos todos menos uno previo: un archivo que empieza con una raya `---` se toma por cabecera YAML (`kb-markdown-title.ts`).

## Next
Fusionado en `main` local. Mirarlo en el navegador antes del push (despliega en Vercel). Sin cambios de base de datos.
