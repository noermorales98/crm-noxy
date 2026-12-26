---
author: Noeli
branch: claude/buscador-rapido-26404a
status: done
---
# Buscador (⌘K): de buscar a hacer

## Intent
El buscador solo encontraba cosas. Ahora también las hace: escribir un correo, crear una tarea o avisar al equipo, sin salir de la pantalla. Rehecho desde cero para teclado en escritorio y pulgar en el teléfono.

## Scope
Dentro: el buscador, `/api/search`, el aviso al equipo (`/api/notifications/team`) y recibir datos ya rellenos en Tareas, Contactos, Empresas, Citas y Correo.
Fuera: vista previa del resultado al lado de la lista, que la IA haga cosas por su cuenta y avisos para una sola persona.

## Decisiones
- Una sola caja para buscar, abrir, crear y preguntar (opciones: una caja / pestañas «Buscar» y «Hacer»).
- Las ventanas de crear son las que ya existían, abiertas encima de la pantalla actual con lo escrito dentro. Correo, deal y proyecto también, desde `ventanas-crear-y-nueva-entrega.md`. Pieza y cotización llevan a su pantalla.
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
- [x] Revisión independiente en dos pasadas: 1 fallo bloqueante y 5 importantes, corregidos
- [x] Tipos, pruebas y compilación con `main` dentro

## Lo que encontró la revisión
- Un doble toque en «Revisar aviso» enviaba sin revisar: en el teléfono los dos botones ocupan el mismo sitio. Ahora se ignora el segundo toque durante 600 ms.
- Editar un aviso tras un corte decía «enviado» sin guardar el texto nuevo. Ahora dice que el anterior sí salió.
- ⌘K encima de una ventana abierta mezclaba datos o borraba lo escrito. Ahora no se abre sobre otra ventana.
- «Recientes» podía guardar una ficha de la cuenta anterior al cambiar de cuenta.
- «Ver sus contactos» y abrir una tarea no hacían nada si ya estabas en esa pantalla.
- La campana cortaba el detalle del aviso; ahora se lee entero.

## Evidence
Última pasada, con `main` (dcab326a) dentro (2026-12-25):
- Pruebas: 2315 bien, 0 mal. Tipos y compilación limpios. Estilo: 0 errores, 5 avisos anteriores.
- `rsc risk --base main`: nivel 1, un revisor. Contra `origin/main` da 2 por migraciones de otra rama ya fusionada en local.
- En pantalla con datos inventados, antes de traer `main` (1280 y 390 px): inicio, resultados, acciones, aviso, IA, sin resultados, sin conexión, fallo del servidor, fallo parcial, persona sin permisos y tema oscuro. En el teléfono, controles de 44 px, texto mínimo de 12 px y sin desbordes.
- Un doble clic real en «Revisar aviso» a 390 px: 0 envíos.
- `npm audit`: 47 avisos en dependencias. Esta rama no cambia dependencias.

No ejecutado:
- Búsqueda y avisos contra una base real: las pruebas usan una base simulada y la vista usa respuestas inventadas. No se mandó ningún correo ni aviso.
- La velocidad con muchos datos: ahora son hasta 12 consultas a la vez (antes 9).
- Las pantallas de Tareas, Contactos, Empresas, Citas y Correo con datos ya rellenos: revisadas por código, no vistas.
- Un teléfono real con su teclado abierto.
- La sesión de `/api/notifications/team` (401 y 400) no tiene prueba propia; revisada por código.

Volver atrás: `git revert -m 1` de la fusión. No hay cambios en la base de datos ni dependencias nuevas.

## Límites conocidos
- Quien marca un aviso como leído lo marca para todo el equipo, como ya pasaba con los demás avisos.
- Una empresa escrita a mano en un contacto, sin ficha, no se encuentra por su nombre: la columna `companyName` aún no está en producción.

## Next
Noeli aprobó la fusión en local el 2026-12-25. Falta probarlo con datos reales y publicar.
