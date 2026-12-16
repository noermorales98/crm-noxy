# FTD · Docs: un solo «+» para crear

## Intención
La dueña no quería los dos iconos sueltos («+» y carpeta) junto a «Docs» en el sidebar. Se juntan en un solo botón más limpio, al estilo de Craft y Notion.

## Alcance
- `src/components/kb/KbSidebarTree.tsx` (`KbRootActions`).
- `src/components/Sidebar.tsx` (fila de «Docs»: `group/kb` y capa `z-20`).

## Checklist
- [x] Un solo «+» de 28px en escritorio, esquina de 8px, que aparece al pasar el cursor por «Docs» o al enfocarlo. En pantallas táctiles se ve siempre.
- [x] El «+» abre un menú con «Nueva página» y «Nueva carpeta», cada uno con su icono. Se cierra con Escape o con un clic fuera.
- [x] El menú queda por encima de las filas del árbol.
- [x] Pruebas y tipos en verde.

## Evidencia
- A 1440×900 en /kb: el «+» tiene opacidad 0 en reposo y 1 con el menú abierto; mide 28×28; el menú lista «Nueva página» y «Nueva carpeta»; el punto central del menú pertenece al menú, no a una fila.
- `npm test`: 1442 pass, 0 fail. `tsc` sin errores en los archivos tocados.

## Siguiente paso
Sin probar: crear de verdad una página o carpeta desde el menú (usa el mismo `create` de antes).
