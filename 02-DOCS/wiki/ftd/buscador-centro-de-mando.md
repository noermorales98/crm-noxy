---
author: Noeli
branch: claude/buscador-rapido-26404a
status: in-progress
---
# Buscador (⌘K): de buscar a hacer

## Intent
El buscador solo encontraba cosas. Ahora también las hace: escribir un correo, crear una tarea o avisar al equipo, sin salir de la pantalla. Rehecho desde cero para teclado en escritorio y pulgar en el teléfono.

## Scope
Dentro: el buscador, `/api/search`, el aviso al equipo (`/api/notifications/team`) y recibir datos ya rellenos en Tareas, Contactos, Empresas, Citas y Correo.
Fuera: vista previa del resultado al lado de la lista, que la IA haga cosas por su cuenta y avisos para una sola persona.

## Decisiones
- Una sola caja para buscar, abrir, crear y preguntar (opciones: una caja / pestañas «Buscar» y «Hacer»).
- Las ventanas de crear son las que ya existían, abiertas encima de la pantalla actual con lo escrito dentro. Correo, deal y pieza llevan a su pantalla; cotización y proyecto, a la suya sin rellenar.
- Ningún envío sale del buscador con un Intro. El correo se abre en su redactor. El aviso pasa por «Revisa antes de enviar», con el foco en «Editar».
- El aviso llega a todo el equipo. La campana es compartida: la tabla no guarda destinatario ni quién leyó. Avisar a una persona exigiría cambiar la base de datos.
- El aviso reutiliza el tipo `NEW_FORM_LEAD` y se reconoce por `entityId = "aviso:<persona>"`, sin migración.
- Tope de 5 avisos por persona cada 10 minutos.
- La Bóveda es solo una pantalla a la que ir. Sus clientes ya no salen en la búsqueda; antes sí.
- La fila de la IA nunca se elige sola: un Intro rápido no gasta una pregunta.
- En el teléfono el campo va abajo, junto al pulgar y encima del teclado.
- Lo escrito viaja en memoria, no en la dirección, y caduca a los 30 segundos.

## Checklist
- [x] Búsqueda con permisos por tipo y organización en cada consulta — prueba: `search-service.test.ts`
- [x] Acciones, órdenes escritas («tarea llamar a Juan») y navegación — prueba: `spotlight.test.ts`
- [x] Aviso al equipo con revisión previa — prueba: `team-notice.test.ts`
- [x] Pantalla nueva en escritorio y teléfono — prueba: vista a 1280 y 390 px con datos inventados
- [ ] Revisión independiente
- [ ] Tipos, pruebas y compilación después del último cambio
