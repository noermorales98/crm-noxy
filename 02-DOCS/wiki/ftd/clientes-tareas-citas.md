---
author: Noeli
branch: clientes-tareas-citas
status: done
merged: 2026-12-25
merged_by: Noeli
---
# Marcas (/clientes), Tareas y Citas: revisión y mejora

## Intent
La dueña pidió revisar y mejorar `/clientes`, `/tasks` y `/appointments`. Lo grave son fallos callados y pasos que faltan: una tarea que no se crea sin avisar, una tarea que no se puede editar y cifras de «vencidas» que no coinciden entre pantallas.

## Scope
Dentro: las tres pantallas, sus diálogos y lo mínimo de sus API. Sin migración.
Fuera: `/pipeline/clientes` (Suscripciones), el detalle de la cita, acciones en bloque y atajos de teclado de Citas (F7), y la zona horaria de la organización frente a la del navegador (F31): cambiaría cómo se lee toda la agenda.

## Hallazgos y checklist
### Marcas (`/clientes`)
- [ ] M1 «Tareas vencidas» contaba las de hoy (se guardan como medianoche UTC). Prueba: `task-list.test.ts`.
- [ ] M2 Las cifras no llevaban a ningún sitio: deals, ganados y vencidas abren su marca en la pantalla que toca. Cobros no: suma suscripciones y deals, que viven en pantallas distintas.
- [ ] M3 Un cobro pendiente salía en rojo como si estuviera vencido.
- [ ] M4 Sin espera visible, sin «Reintentar» y sin botón en el estado vacío.
- [ ] M5 Todos los botones se llamaban «Abrir» para el lector de pantalla.
- [ ] M6 El importe ganado no se veía en el teléfono.
- [ ] M7 Con muchas marcas no se podía buscar.
- [ ] M8 El diálogo de alta era una copia propia y al crear no confirmaba nada.

### Tareas (`/tasks`)
- [ ] T1 Si crear fallaba, no se decía nada.
- [ ] T2 Una tarea no se podía editar.
- [ ] T3 Los desplegables se pedían al entrar y un solo fallo rompía la pantalla.
- [ ] T4 La lista no separaba lo vencido, lo de hoy y lo demás.
- [ ] T5 Sin búsqueda.
- [ ] T6 Los números de las pestañas ignoraban el filtro de proyecto y se repetían tres veces.
- [ ] T7 Fecha suelta a la derecha sin decir qué era (la de creación).
- [ ] T8 Con filtro de proyecto, la tarea nueva no quedaba en ese proyecto.
- [ ] T9 Cerrar el diálogo perdía lo escrito sin avisar; campos sin etiqueta enlazada.
- [ ] T10 Contacto, cita, proyecto y deal eran texto sin enlace (el deal ni salía).
- [ ] T11 Errores del servidor en inglés; una fecha mala daba un 500.
- [ ] T12 Completadas en orden de fecha límite y sin tope: ahora la última que se tocó primero (no se guarda cuándo se completó), de 50 en 50.

### Citas (`/appointments`) — pendientes de la crítica 23/40
- [ ] F3 F21 Cifra repetida y chip «Confirmada» en todas.
- [ ] F10 «Deshacer» al completar, marcar «No asistió» o reabrir.
- [ ] F12 F13 Hora propuesta: la siguiente media hora del reloj; avisa si ya pasó o si se empalma, antes de guardar.
- [ ] F17 «Ahora» avanza solo y la lista se pone al día al volver.
- [ ] F23 F25 Error con «Reintentar» y estado vacío con botón.
- [ ] F24 Error junto a su campo.
- [ ] F26 F27 F28 Canceladas legibles, sin franja lateral, horas de inicio y fin.
- [ ] F5 F18 F30 F32 F33 Menú sin recortes, ventana común, nombre leído de «42+», teclado de teléfono.
- [ ] R1 Grave, ya existía: editar una cita desde la lista le quitaba el tipo y la dejaba como «Apartado». Lo encontró la revisión independiente.
- [ ] F34 «Con quién» busca en los contactos y rellena correo y teléfono.

## Evidence
(se rellena al terminar)

## Next
Fusionado en main el 2026-12-25 (2f289075).
