---
author: Noeli
branch: boveda-graves
status: done
merged: 2026-12-25
merged_by: Noeli
---
# Bóveda: los 55 avisos de la crítica (15/40)

## Intención
La crítica de `/boveda` dejó 55 avisos, 13 graves. La dueña pidió primero los graves y luego todos. Lo importante: que cada acción diga qué pasó y que no se pierdan contraseñas ni cobros.

## Alcance
- **Ficha y accesos:** F1-F6, F8, F9, F15, F16, F21, F23, F24, F28, F30, F33-F35, F38-F40, F42-F44, F48, F52, F54.
- **Ventanas y borrar cliente:** F10, F11, F13, F14, F17, F18, F27, F31, F47, F49, F50, F53.
- **Lista, barra y buscador:** F7, F19, F20, F22, F25, F26, F29, F32, F36, F37, F41, F45, F46, F51, F55.
- **Permisos:** F12, con una lista propia de la Bóveda (`/api/vault/clients`).
- **Fuera:** pedir cada contraseña solo al mostrarla y registrar quién la vio. Es una decisión de la dueña.

## Tareas
- [x] Servidor: lista propia, validación de la etiqueta — pruebas en verde
- [x] Ficha, accesos y formularios — visto en pantalla
- [x] Ventanas y borrado de cliente — visto en pantalla
- [x] Lista, barra lateral y buscador — visto en pantalla
- [x] Tipos, estilo, pruebas y compilación
- [x] Revisión independiente

## Evidencia
- `npm test`: 2226 de 2226. `tsc` y `eslint` de los archivos nuevos: sin avisos. `next build`: correcto.
- Revisión independiente: 12 fallos encontrados y 11 corregidos (B1-B7, B9-B12). El más serio: la ventana de borrado podía decir «sin cobros» con un dato viejo; ahora el servidor responde 409 y se pregunta otra vez.
- En pantalla con datos inventados, a 1280 y 390 px: errores visibles, doble clic guarda una vez, editar manda solo lo que cambió, copia que falla lo dice, borrado con «Reintentar», buscador con teclado, foco de vuelta, tema oscuro con los colores forzados.

## Sin comprobar
- Teclado de un iPhone real y lector de pantalla real.
- Suscripciones usa la nueva ventana de borrado: probada desde la Bóveda, no desde esa pantalla.

## Pendiente de decidir
- B8: el cobro automático del mes solo se crea al abrir Suscripciones o al crear un proyecto. Antes también al abrir la Bóveda. Conviene una tarea programada; la tabla no impide cobros duplicados.
- Pedir cada contraseña solo al mostrarla y registrar quién la vio.

## Siguiente paso
Decidir lo pendiente.
