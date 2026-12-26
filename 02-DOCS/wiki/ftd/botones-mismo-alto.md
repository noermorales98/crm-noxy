---
author: Noeli
branch: main
status: done
---
# Botones y campos con el mismo alto

## Intent
La dueña vio botones de distinto alto en la misma fila. Causa: una regla global daba 44 px a los `<button>` en escritorio y los enlaces con aspecto de botón medían 40. Además había controles a 36, 38 y 42.

## Scope
Dentro: un solo alto en la aplicación, 40 px en escritorio y 44 en móvil.
Fuera: barra lateral, barra inferior del móvil, acciones pequeñas (32 px) en filas densas y páginas públicas.

## Checklist
- [x] Regla global a 40 px en escritorio
- [x] Clases compartidas de campo y botón
- [x] Enlaces, iconos, fechas, horas y pantallas con alto propio (Correo, Docs, cita, Social, Videos)
- [x] Prueba que lo fija: `src/components/ui/control-height-contract.test.ts`

## Evidence
- Medido en la aplicación con sesión, a 1280 px, leyendo solo alturas: 27 pantallas y fichas y 4 ventanas de crear. Las filas de botones y campos miden 40.
- A 390 px, la cabecera de Tipos de cita mide 44/44/44, sin desborde.
- Revisión independiente: seis hallazgos; cinco corregidos y la barra lateral se queda como excepción.
- No medido: Bóveda (no se abre), detalle de cita y ventanas de Social y Videos.

## Next
Nada pendiente. Se deshace con `git revert`.
