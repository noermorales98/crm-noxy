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

## Siguiente paso
Opcional: la página de una carpeta (`KbFolderView`) todavía usa las 3 cifras y las etiquetas. Se puede llevar al mismo estilo.
