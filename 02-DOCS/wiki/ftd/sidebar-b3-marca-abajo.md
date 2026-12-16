---
author: Noeli
status: done
---

# Sidebar B3: buscador arriba, modos en franja con ficha blanca, marca y cuenta abajo

## Intent
La dueña veía el sidebar saturado y tiene varias marcas. Comparó propuestas a tamaño real en una página de prueba (A, B, C y luego B1–B5, con la pantalla real al lado) y eligió la **B3** con las pestañas de **ficha blanca**.

## Scope
- **Cabecera:** contraer a la izquierda; notificaciones y búsqueda a la derecha. La marca ya no está arriba.
- **Buscador:** campo «Buscar ⌘K» con el fondo del sidebar (solo borde), abre la búsqueda global.
- **Modos:** solo iconos dentro de una franja gris (5 columnas iguales, esquina de 10px). El activo es una ficha blanca con sombra suave y trazo más marcado. El nombre sale al pasar el cursor.
- **Lista del modo:** igual que antes (avisos, correos sin leer, listas de Correo/Docs/Contenido).
- **Pie:** una tarjeta con el logo de la marca, su nombre y la persona (foto en la esquina, nombre y rol). Su menú (`AccountMenu` con `brand` y `top`) trae: **Tus marcas** (cambio real con `useOrgSwitch`, buscador si hay más de 5, «Nueva marca»), Perfil, Equipo, Ajustes, Modelos de IA, Tema y Cerrar sesión.
- **Fuera:** el bloque «Hoy» ya no se muestra (`SidebarToday` queda sin usar). El selector de marca de arriba solo sigue en el modo contraído.
- **Contraído (⌘B)** y **móvil** sin cambios.

## Checklist
- [x] 1440px: cabecera, buscador, franja con 5 iconos y tarjeta abajo, como en la prueba.
- [x] Menú de la tarjeta: 4 marcas reales, Nueva marca, Perfil, Equipo, Ajustes, Modelos de IA, Tema, Cerrar sesión; cabe en pantalla (577px de alto en 900).
- [x] Contraer y expandir: 64px ↔ 256px.
- [x] Móvil (375px): sigue con su menú «Más».
- [x] `npm test`: el contrato del shell ahora pide la franja con ficha blanca (antes, pestañas circulares).

## Evidence
Revisado en el navegador con la cuenta real; no se cambió de marca ni se cerró sesión durante la prueba.

## Next
- Decidir si se borra `SidebarToday` / `SidebarNewButton` (ya no se usan).

## Ajuste de tamaños
- La regla global de 44px mínimo en botones (`crm-framed.css`) agrandaba el buscador (44px) y aplastaba la tarjeta (44px). Se fijan como en la vista previa, solo en escritorio: buscador `lg:h-9 lg:!min-h-9` (36px) y tarjeta `h-14 !min-h-14` (56px). En táctil el buscador sigue en 44px.
- Evidencia (1440×900): buscador 231×36, franja 231×32, tarjeta 231×56.

## Ajuste: hover de la tarjeta y barra inferior
- La tarjeta del pie ya no oscurece su borde al pasar el cursor: el borde se queda igual y solo sube una sombra suave.
- La barra inferior del móvil lleva una sombra ligera para no perderse sobre fondo blanco cuando la apariencia es «bordes suaves» o «sin bordes». Evidencia: sombra aplicada con `data-borders="none"` a 375px.
- Buscador con «bordes suaves» o «sin bordes»: la dueña eligió la idea 1 (fondo suave). Toma el mismo gris de la franja de modos (`nav-active` al 70 %) solo con esos dos ajustes; con bordes normales sigue transparente con borde. Evidencia: con `data-borders="none"`, buscador y franja con el mismo fondo.

## Ajuste visual (crítica con impeccable)
- Una sola medida en escritorio: buscador, franja de modos y filas a 36px (las filas ya pintaban 36px dentro de sus 44px). Botones de cabecera a 36px.
- Franja con aire: 3px de margen interior, fichas de 30px, iconos de 18px, esquinas concéntricas 12px/9px; iconos inactivos en `text-secondary-strong`.
- Ritmo: 8px entre buscador y modos, 16px entre modos y lista. Sidebar de 272px con 14px de margen lateral.
- Tarjeta: el isotipo de Noxy va en un cuadro blanco de 32px con borde, para que la foto se apoye en su esquina.
- El buscador ya no oscurece su borde al pasar el cursor: solo se tiñe de gris.
- Evidencia (1440×900): sidebar 272; buscador 243×36; franja 243×36; ficha 46×30; fila 36; huecos 8 y 16; tarjeta 243×56; logo 32×32; sin desborde.
