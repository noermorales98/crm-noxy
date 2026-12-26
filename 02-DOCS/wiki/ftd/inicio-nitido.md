---
author: Noeli
branch: inicio-nitido
status: done
merged: 2026-12-26
merged_by: Noeli
---
# Inicio: tema Nítido, widgets en columnas, iconos y gráficos

## Intent
La dueña tomó una captura de referencia y pidió su paleta como tema, un «Hoy» que no ocupe todo el ancho, y los iconos y gráficos que faltan.
Origen: crítica de Inicio 26/40 (2026-12-26, hallazgos F1, F2, F3, F4, F5, F6, F10, F13, F14). Alcance aprobado por ella: «Todo el boceto. Tema, reparto, iconos y gráficos con datos ya cargados; sin tendencias».

## Scope
Dentro: tema `noxy-crisp` («Nítido»); «Hoy» a 2/3 con el primer widget de la vista a 1/3 desde `xl`; iconos en cifras, títulos y filas; gráficos con datos ya cargados.
Fuera: tendencias, consultas nuevas a la base (la barra de mensualidades reutiliza la carga de la cifra «Clientes con pago pendiente»), cambios de base de datos, filtrar «Hoy» por vista, los widgets y el orden guardados de cada persona, activar el tema por ella.

## Checklist
- [x] Tema Nítido (claro y oscuro) — prueba de contraste AA y azul conservado en oscuro
- [x] «Hoy» + acompañante; el resto en filas de 2 o 3 sin huecos — pruebas de `dashboard-layout`
- [x] Iconos en cifras (lectura y edición), títulos y filas de «Hoy» — contrato y pantalla
- [x] Gráficos: etapas con su medida dicha, semana por día, mensualidades, ganadas y perdidas — pruebas puras y pantalla
- [x] DESIGN.md enmendado
- [x] Pruebas, tipos, build, `rsc risk` y revisión

## Evidence
- Pruebas: base 2453 pasan, 0 fallan; final 2464 pasan, 0 fallan. `tsc --noEmit` sin errores. `next build` correcto.
- `rsc risk --base main`: nivel 1. Un revisor independiente encontró cuatro fallos, los cuatro corregidos: la barra de mensualidades contaba solo los 8 clientes de la lista; «Pendientes» y «Atrasadas» se confundían en temas rojos; las filas del acompañante se recortaban también en móvil; una semana con 100 piezas o más saldría incompleta (ahora no hay gráfico).
- Pantalla en `localhost:3000`: Mi día, Ventas y Contenido a 1440; Mi día a 390 sin desborde; «Personalizar»; Nítido claro y oscuro poniendo sus variables en la página, sin guardarlo como tema. Ahí se vio que los botones secundarios no se distinguían en Nítido: el gris pasó de `#FAFAFA` a `#F0F0F1`.
- Lint: un error y dos avisos en los archivos tocados, los tres anteriores a este cambio.
- `npm audit`: hay avisos en dependencias; este cambio no toca ninguna.
- No ejecutado: gráficos de mensualidades y de cierres del mes en pantalla (ninguna vista los tiene puestos); Nítido elegido desde Ajustes; lector de pantalla.

## Next
Fusionado en main el 2026-12-26 (0885be64).
