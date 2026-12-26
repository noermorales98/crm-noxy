---
author: Noeli
branch: citas-horarios
status: in-progress
---
# Tipos de cita y Disponibilidad: rediseño con menos scroll

## Intent
La dueña pidió rediseñar `/appointment-types` (con sus ventanas) y `/availability`, y reducir el scroll. Además había tres fallos que destruían o mentían: borrar un tipo o un horario borraba sus citas, un horario se podía editar desde otra marca y un «día extra» nunca se abría en el calendario público.

## Dirección
Herramienta de trabajo, no panel. La pregunta que manda es «¿cuándo pueden reservarme?».
- **Tipos de cita:** una fila por tipo, con el enlace a un toque. Solo se señala lo raro (en pausa, sin correo), no «Activo» en todas.
- **Ventana de tipo:** lo que siempre se decide (nombre, duración, horario) a la vista; lo demás plegado. Sin scroll con lo plegado.
- **Disponibilidad:** cada horario es una tira de siete días, no siete filas. Al lado, un calendario de cuatro semanas con el resultado real. Bloqueos y días extra en una sola lista corta.
- **Ventanas:** una sola para «fecha especial» (cerrar o abrir), con rango de días en un paso.

## Scope
Dentro: las dos pantallas, sus ventanas y sus API; la altura de los botones de cabecera, común a todas las pantallas; las reglas que calculan los huecos públicos y su comprobación al reservar. Sin migración.
Fuera: el diseño de las páginas públicas de reserva, el día según la zona del invitado (T10), y el correo de confirmación (T16, T17).

## Checklist
- [x] Borrar un tipo con citas o un horario en uso se rechaza y dice por qué (T1, D1)
- [x] Un horario solo lo edita su marca, y editar el nombre no borra sus horas (D2)
- [x] El día extra se abre en los tres calendarios públicos (D3)
- [x] Reservar comprueba bloqueos, horario, margen y máximo de días (T8, D11, T11, T32)
- [x] Horas al revés, vacías o empalmadas se rechazan (D4, D5, T33)
- [x] Varios tramos por día (D12) y copiar a otros días (D38)
- [x] Rango de días en un solo bloqueo (D6, D13), editable (D17), con aviso de citas ese día (D10)
- [x] Pausar, duplicar y ver la página de un tipo (T2, T28)
- [x] Enlace limpio, único y con aviso al cambiarlo (T3, T6, T7, T12, T13)
- [x] El formulario con cita avisa si el horario ya se ocupó, antes de guardar nada (T9)
- [x] Botones de cabecera con el mismo alto
- [x] Vistas en 1280 y 390 px, medido el scroll
- [x] Revisión independiente

## Evidence
Vista con datos inventados y API simulada; nada se guardó contra una base.
- **Scroll en 1280×800:** Tipos de cita, su ventana (569 px, con lo plegado) y Disponibilidad caben enteras. Editar un horario con dos tramos en cuatro días baja 130 px.
- **Scroll en 390×844:** la ventana de tipo cabe; Disponibilidad mide 1165 px con dos horarios, calendario y tres fechas.
- **Cabecera:** «Ordenar», «Disponibilidad» y «Nuevo tipo» miden 40 px en ordenador y 44 en teléfono.
- **Vacío y fallo:** cada bloque lo dice por separado, con su botón.
- **Citas en el rango:** avisa («Ya tienes 2 citas…») y al segundo toque manda `confirmed: true`.
- **Horas al revés:** el error sale junto al día y no se manda nada. Cerrar con cambios pregunta.
- **Reglas:** `booking-hours.test.ts` cubre huecos, tramos, días extra, bloqueos y textos.
- **Suite 2251 en verde, tipos sin errores, compilación correcta.** eslint: solo `no-explicit-any` que ya estaban.
- **Revisión independiente (nivel 1):** seis hallazgos, los seis corregidos.

No ejecutado: guardar y reservar contra una base real, dos reservas a la vez y auditoría de dependencias. Los borrados y permisos se prueban por contrato de código, no contra la base.

## Next
Ver las pantallas con datos propios. Se deshace con `git revert` de la fusión; no hay migración.
