---
author: Noeli
branch: ventanas-crear
status: done
---
# Crear deal, correo y proyecto sin cambiar de pantalla, y «Nueva entrega» rehecha

## Intent
Desde el buscador, deal, correo y proyecto se abren en su ventana, encima de la pantalla actual, igual que Tarea. Además, criticar y mejorar `/projects/create`.

## Scope
Dentro: las tres ventanas, el redactor de Correo reutilizable, `/projects/create`, la ventana de editar proyecto y sus rutas de guardar.
Fuera: cotización y pieza, que siguen yendo a su pantalla. Unificar las palabras «proyecto» y «entrega».

## Decisiones
- En la pantalla que ya enseña la lista, se abre la ventana de esa pantalla, para que lo nuevo aparezca al guardar.
- El redactor es uno solo (`useComposer`), usado por Correo y por la ventana (opciones: uno solo / una versión corta aparte).
- Con varias cuentas de correo, la ventana pide elegir. Con una sola, la pone.
- Cliente, empresa, contacto y cuenta se eligen escribiendo (opciones: escribir / lista desplegable larga).
- Elegir un cliente rellena su empresa y su contacto, sin pisar lo elegido a mano.
- En el teléfono y la tableta, «Crear entrega» queda fijo abajo y se quita la barra de navegación.

## Crítica de la pantalla anterior
- Iconos y ejemplo en inglés; errores del servidor también.
- Colores fijos que rompían el tema oscuro.
- Mucho scroll para siete datos, y listas largas sin búsqueda.
- El botón de crear salía apagado sin decir por qué.
- Si una lista no cargaba, no se avisaba.
- Salir borraba lo escrito sin preguntar.

## Checklist
- [x] Ventanas de deal, correo y proyecto — prueba: `create-windows-contract.test.ts` y vista con datos inventados
- [x] Correo igual que antes: responder, borrador solo, Atrás y enviar — prueba: vista y comparación con `main`
- [x] `/projects/create` en 1280 y 390 px, claro y oscuro — prueba: vista
- [x] Cliente que rellena empresa y contacto — prueba: `project-form.test.ts`
- [x] Un deal en pesos se guarda en pesos — prueba: `project-form.test.ts`
- [x] Revisión independiente: 0 bloqueantes, 2 fallos corregidos

## Lo que encontró la revisión
- Quitar un cliente y elegir otro dejaba la empresa y el contacto del primero.
- Un nombre escrito entero sin tocar la lista se perdía al salir del campo.

## Fallo anterior corregido
Crear un deal en MXN lo guardaba en USD, porque la ruta no leía la moneda. Los deals ya guardados no se cambian.

## Evidence
Última pasada, con `main` (91afc021) dentro (2026-12-25):
- Pruebas: 2351 bien, 0 mal. Tipos y compilación limpios.
- Estilo: 47 errores `no-explicit-any` en archivos que ya los tenían (51 en `main`). Ninguno en archivos nuevos.
- `rsc risk --base main`: nivel 1, un revisor.

No ejecutado:
- Nada contra una base real, ni envíos de verdad.
- Un teléfono real con su teclado abierto.
- Programar un correo desde la ventana: el código es el de siempre, no se probó.

Volver atrás: `git revert -m 1` de la fusión. Sin cambios en la base ni dependencias nuevas.

## Límites conocidos
- La flecha de volver y el menú salen de «Nueva entrega» sin preguntar. Cancelar, cerrar y recargar sí avisan.
- Quien solo tiene permiso de Correo no puede cargar las cuentas, como ya pasaba en Correo.

## Next
Noeli aprobó juntarlo en local el 2026-12-25. Falta probarlo con datos reales y publicar.
