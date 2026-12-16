---
author: Noeli
branch: main
status: done
---

# Cotización nueva: rediseño con menos scroll

## Intent
La dueña no quedó conforme con el primer ajuste de /cotizaciones/nueva y pidió rediseñarla evitando tanto scroll.

## Scope
`src/components/quotes/QuoteForm.tsx` (también sirve a «Editar cotización»). Mismos datos, validación y envío; solo cambia la disposición.
- Escritorio (≥1024px): dos columnas. Izquierda: Cliente, Conceptos, Notas y términos. Derecha: «Resumen» fijo al bajar con Emite, Moneda, Vigencia, Subtotal, IVA, Total, «Cobrar en dos pagos» y los botones.
- Cliente: con un contacto elegido se ve en una línea con «Editar datos»; para un cliente nuevo, Nombre y Correo, y «Empresa, teléfono y dirección» plegado (se abre solo si ya hay datos).
- Conceptos: en móvil, descripción y debajo Cant. / Precio unit. / Desc. % y borrar en una fila, con el importe junto a «Ayuda de IA».
- Notas y términos: plegado, con un resumen de lo que contiene; abierto al editar si hay notas.
- Móvil: barra fija con el total y «Crear cotización» justo encima de la barra de navegación.
- Textos más cortos: se quitan las explicaciones largas de Remitente y Pagos parciales.

## Checklist
- [x] 1280×800: la cotización nueva cabe entera sin scroll.
- [x] 375px: alto de la página de 2430px a 1328px; sin desbordamiento; ningún control bajo 44px.
- [x] Elegir un contacto deja el bloque Cliente en una línea de datos (sin campos).
- [x] Barra fija del móvil entre 670 y 736px, encima de la barra de navegación (738px).

## Evidence
- Navegador a 375×812 y 1280×800. No se guardó ninguna cotización.
- `npm test`: 1430 pasan, 0 fallan. `tsc` sin errores en el archivo.

## Límites
- No se probó «Editar cotización» con una cotización real ni el guardado.

## Next
Nada pendiente.
