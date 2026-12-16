---
author: Noeli
branch: main
status: done
---

# Cotización nueva, clientes de contenido, Social Hub y ficha del deal

## Intent
Mejorar la experiencia en móvil y escritorio de cuatro pantallas que la dueña señaló: /cotizaciones/nueva, /contenido/clientes, Social Hub (sobre todo la franja de cuentas) y /pipeline/:id.

## Scope
- `app/globals.css`: los campos de formulario (`input`, `select`, `textarea`) recuperan su contorno con tema personal. Una regla antigua dejaba transparentes los bordes `border-subtle`, y un campo blanco sobre tarjeta blanca no se veía. Afecta a todos los formularios que usan el estilo compartido.
- `src/components/quotes/QuoteForm.tsx`: tarjetas con `p-4` en móvil; cada concepto es una tarjeta con Cantidad / Precio unit. / Desc. % rotulados (desde md sigue la tabla); totales a lo ancho sin salirse; barra fija al pie con el total y «Crear cotización» (en móvil, encima de la barra de navegación).
- `src/components/content/ContentClientsView.tsx`: en móvil, tarjeta compacta que abre el calendario al tocarla, con Editar / Eliminar en «⋯»; el selector Tarjetas/Tabla solo desde 640px.
- `src/components/social/SocialHubView.tsx`, `SocialAccounts.tsx`, `SocialCalendar.tsx`: cliente y cuentas en un solo bloque; en móvil el cliente a lo ancho y las cuentas en una fila que se desliza; botones de 44px; mes en una línea.
- `src/components/DealDetailClient.tsx`: valor y etapa bajo el título (móvil y tableta); botones rápidos de 44px en táctil; Notion / Archivar / Eliminar en «⋯» en móvil; etapas y pestañas sin barra de scroll visible; tipos de actividad en una fila deslizable; la página ya no se desplaza de lado.

## Checklist
- [x] Campos con contorno visible (rgb 215,218,225) en /cotizaciones/nueva.
- [x] Cotización a 375px: conceptos rotulados, totales dentro de la tarjeta, barra fija; a 1280px, tabla alineada y barra fija.
- [x] Clientes de contenido a 375px: 5 clientes en una pantalla (antes 3) y botón «Nuevo» visible (antes cortado).
- [x] Social Hub a 375px: bloque de cuentas de ~130px (antes ~260px), sin controles bajo 44px, sin desbordamiento; 1280px en una fila.
- [x] Ficha del deal a 375px: «$45,000 MXN · Cotizado» arriba, acciones en una fila con «⋯» (Enviar a Notion, Archivar, Eliminar deal), sin scroll lateral; 1280px sin cambios visibles salvo tamaños.

## Evidence
- Navegador a 375×812 y 1280×800 en las cuatro rutas. No se guardó ni envió nada.
- `npm test`: 1430 pasan, 0 fallan. `tsc` sin errores en los archivos tocados.

## Límites
- Solo se comprobó el tema claro; el contorno de campos en tema oscuro usa el mismo token y no se revisó a mano.

## Next
Nada pendiente.
