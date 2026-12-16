# FTD · /kb más editorial (al estilo Craft)

## Intención
La dueña pidió seguir con /kb después de la crítica con impeccable. Quería además mejorar el árbol de Docs del sidebar: los iconos en círculos de colores pesaban demasiado y los títulos se cortaban pronto.

## Alcance
- `src/components/kb/KbSidebarTree.tsx`: filas del árbol.
- `app/kb/page.tsx`: página de inicio de Docs.

## Checklist
- [x] Árbol: iconos sueltos de 16 px en su color, sin círculo. Sangría de 16 px por nivel y flecha pegada al borde, así los títulos ganan espacio.
- [x] Cabecera: en escritorio solo «Nueva página». Las carpetas se crean con el «+» de Docs. En el móvil, sin barra lateral, se queda también «Nueva carpeta».
- [x] Las 3 cifras se cambian por «Recientes»: 4 tarjetas en escritorio y 2 en el móvil.
- [x] Lista «Todas las páginas» sin etiquetas: solo «Borrador» aparece como texto en la línea de datos y «Carpeta» como dato. La flecha solo sale al pasar el cursor.
- [x] Pruebas en verde.

## Evidencia
- A 1440×900: el árbol muestra «Ficha: EnglishOn Puebla» completo, que antes salía cortado. Hay un solo botón arriba y 4 tarjetas en Recientes.
- A 375 px: sin desborde horizontal; botones «Nueva carpeta» y «Nueva página»; 2 tarjetas.
- `npm test`: 1442 pass, 0 fail. `tsc` sin errores en estos archivos.

## Vista de carpeta (`src/components/kb/KbFolderView.tsx`)
- [x] Fuera las 4 tarjetas de cifras, las 2 gráficas y la «Vista de árbol» (repetía el árbol del sidebar). Las cifras van en una línea bajo el título: «7 páginas · 1 borrador».
- [x] Acciones en escritorio: «Nueva página» como botón principal; «Nueva carpeta» y «Exportar PDF» como iconos discretos. En el móvil sigue el menú de crear y el botón de exportar.
- [x] «Recientes» solo desde 5 páginas, para no repetir la lista en carpetas pequeñas.
- [x] «En esta carpeta» con el mismo estilo que «Todas las páginas»: fecha, «Carpeta» como dato y solo «Borrador» como excepción.
- Evidencia (1440×900): «Datos Personales» (2 páginas) sin Recientes; «Angie Morales» (7) con 4 tarjetas y lista de 7. `npm test`: 1442 pass, 0 fail.

## Siguiente paso
Sin probar: crear una carpeta o exportar el PDF desde los iconos nuevos (usan las mismas funciones de antes).
