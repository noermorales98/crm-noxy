---
author: Noeli
branch: main
status: done
---

# Asistente: «Nuevo» siempre abre un chat y la barra enseña los chats primero

## Intención

Petición de Noeli (2026-12-26): «Nuevo» funciona una vez y luego no responde; criticar y simplificar la barra lateral en `/assistant/new`, porque los chats quedan hasta abajo.

**Causa del fallo.** Tras la primera respuesta, el chat cambia la dirección con `history.replaceState`, sin cambiar de pantalla. Para Next seguía siendo la pantalla «new»: pulsar «Nuevo» cambiaba la dirección, pero dejaba el chat anterior a la vista, y lo siguiente que se escribía se guardaba en ese chat.

## Crítica de la barra

| Qué fallaba | Ahora |
|---|---|
| Siete pantallas de Contenido antes de los chats: el primero empezaba a 520 px de 810. | En el asistente la barra enseña solo los chats. Pulsar la pestaña «Contenido» enseña su menú; pulsarla otra vez, o «Asistente», devuelve a los chats sin salir del que está abierto. |
| Dos buscadores casi iguales, uno encima del otro. | Primero, una lupa junto a «Nuevo chat»; después se quitó: «Buscar» encuentra también los chats. |
| «Nuevo» no decía qué crea. | «Nuevo chat». |
| «Recientes» repetía otra lista de historial debajo del historial. | No sale en el asistente. |
| Líneas arriba y abajo para encajar una lista dentro de otra. | Sin líneas: ya no hay lista dentro de lista. |
| Solo 8 chats antes de «Ver todas». | 15, porque ahora caben. |

## Alcance

Dentro: pantalla de chat nuevo y barra lateral de escritorio en `/assistant`.
Fuera: el riel contraído, el menú del teléfono y mover el Asistente a otra sección.

## Lista

- [x] «Nuevo» abre un chat vacío siempre: tras una respuesta, mientras responde y con un agente
- [x] Volver atrás a un chat recién creado enseña ese chat, no una pantalla vacía
- [x] Barra con los chats arriba, y el menú de Contenido a un clic
- [x] Pruebas, tipos y revisión

## Segunda vuelta: cómo se vuelve (2026-12-26)

Petición de Noeli: al desaparecer el menú no se sabe cómo regresar; que sea fácil para quien no conoce el CRM.

Crítica con impeccable, dos evaluaciones separadas: 24/40. El detector no encontró avisos.

- [x] Cabecera «‹ Menú · Asistente» sobre los chats: dice dónde estás y cómo volver
- [x] En el menú, la fila «Asistente» dice «Ver chats ›»; el foco del teclado acompaña en los dos sentidos
- [x] Un título ocupa el sitio del botón en el menú, para que un doble clic no saque del asistente

- [x] Acceso fijo «Asistente» junto a «Buscar», en todas las secciones y también en el riel (elegido por Noeli)
- [x] «Nuevo chat» en el riel, dentro del asistente (elegido por Noeli); fuera, el icono «Asistente» ya abre uno nuevo
- [x] Un solo buscador: «Buscar» (⌘K) encuentra los chats propios por nombre, agente o mensajes; en el asistente salen primero (elegido por Noeli)
- [x] Nombres automáticos de hasta 30 letras, sin el relleno de la pregunta; si ya existe uno igual llevan la fecha, o la hora si es del mismo día. Los escritos a mano y los chats viejos no cambian (elegido por Noeli)
- [x] Barra en modo oscuro: lo activo se lee más que el resto y la barra de desplazamiento no compite. Solo en oscuro (elegido por Noeli)
- [x] El mismo arreglo en todo el CRM: pestañas, iconos y listas, solo en oscuro (elegido por Noeli)
- [x] Calendario de contenido en oscuro dentro del CRM; el público no cambia (elegido por Noeli)
- [x] «Buscar» y «Asistente» unidos en «Buscar o preguntar»; sustituye al acceso fijo de antes (elegido por Noeli tras la crítica)
- [x] Icono de «Asistente»: la carita, como la que flota (pedido por Noeli)
- [x] «‹ Menú» pasa a fila discreta «‹ Menú de Contenido», sin recuadro ni título visible (elegido por Noeli tras la crítica)

Pendiente de decidir: un solo indicador de foco.

## Pruebas

- Fallo reproducido antes del cambio: dirección `/assistant/new` con el chat anterior en pantalla.
- En `localhost:3000`, a 1280 px y con la respuesta simulada (sin escribir en la base): «Nuevo chat» vacía la pantalla tras una respuesta, dos veces seguidas, a media respuesta, con un agente y tras un error. «Atrás» abre el chat correcto.
- Primer chat a 227 px de 810; antes, a 520.
- `npm test`: 2368 bien, 0 mal. Pruebas de `app/`: 20 bien, 0 mal. Tipos correctos. Sin avisos de lint nuevos.
- Un revisor independiente: tres casos, corregidos (cuentas con un solo modo, volver a los chats sin salir del abierto y «Nueva conversación» tras un error).

No ejecutado: `next build`, una respuesta de un modelo real, una cuenta con un solo modo (revisada por código).

`rsc risk` da nivel 2 por dos migraciones de commits anteriores sin subir, no por este cambio.

Volver atrás: `git revert` del commit. No hay migraciones.

Acceso fijo: probado a 1280 px en las cinco secciones (Trabajo, Ventas, Correo, Biblioteca, Contenido), con los dos nombres enteros; desde Ventas abre los chats con un clic y, dentro del asistente, vuelve al mismo chat. También sale en el riel. «⌘K» pasa al aviso del buscador porque no cabía. Sin probar: cuentas sin permiso de asistente o con una sola sección.

«Nuevo chat» en el riel: tres respuestas simuladas seguidas y el «+» vació la pantalla las tres veces.

Revisión independiente: cuatro fallos en la barra, corregidos: el menú se cerraba al abrir un destino en otra pestaña y al terminar la primera respuesta; la pestaña alternaba sin verse en el riel; «Asistente» se anunciaba como página actual por duplicado.

Un solo buscador: con datos reales, «citas» da 4 chats (uno por sus mensajes), «sunny» uno por su agente, y también salen desde Ventas. La revisión independiente no encontró forma de ver chats ajenos; se corrigió que un chat por nombre quedara fuera si otros más recientes lo mencionaban. Límites aceptados: hasta 10 chats por búsqueda; los muy antiguos sin agente guardado no salen por el nombre del agente. `app/api/assistant/conversations/search` queda sin uso.

Nombres de chat: reglas probadas con tests, también con las preguntas de los chats reales; la pantalla envía el nombre de la plantilla como sugerido. La revisión independiente encontró nombres mal recortados, corregidos. Sin probar: un chat real de principio a fin, porque crearía un chat de verdad. El título de arriba no enseña la fecha hasta volver a abrir el chat.

Modo oscuro: se corrige en el origen (`darkTheme` y `navActiveInk` en `src/lib/crm-themes.ts`), no en cada pantalla. La tinta de lo elegido es el texto principal y su fondo sale del color de acción ya aclarado. En los 18 temas el fondo elegido da al menos 1.2 sobre cualquier superficie (antes, 1.03). El color de botones y enlaces sube un paso de claridad en oscuro para seguir pasando AA. Los casos sueltos están en `darkPaletteOverrides`. En claro no cambia ningún color.

Vistas en oscuro (tema Plata, 1280 px): Inicio, Tareas, Entregas, Pipeline, Correo, Perfil, Contenido, Clientes de contenido y Calendario. La revisión independiente encontró elegidos con otra tinta, un icono fijo casi invisible y avisos poco legibles en Lima; corregidos después de la revisión y cubiertos por tests. Sin ver: Redes, ficha de deal, Docs, el resto de temas y teléfono.

Calendario de contenido: rejilla, filtros y ventana de detalle siguen el tema oscuro con variables `--ncc-*` que solo existen con `data-crm-scheme="dark"` (`app/globals.css`). La vista pública no lleva esa marca y usa los colores de reserva; lo vigila `calendar-dark-contract.test.ts`. Visto en oscuro a 1280 px el calendario general y su detalle; en claro, mismos colores. Sin ver: calendario público en el navegador, el de un solo cliente y teléfono. Sin revisión independiente.

Encontrado y no tocado: en Perfil, la etiqueta sobre la foto sale en blanco en oscuro.

Buscar o preguntar: `npm test` 2379 en verde, tipos limpios. Visto en claro: barra abierta y estrecha, ventana al abrirse, vista de preguntar sin enviar nada, una pregunta escrita que sube al primer puesto, etiqueta de la carita y teléfono a 375 px. No se ha enviado ninguna pregunta real en la prueba. Una revisión independiente encontró cuatro fallos, corregidos y con test o prueba en pantalla: una orden con «?» se enviaba al asistente, volver atrás repetía la pregunta, «Ver tus chats» no enseñaba chats en el teléfono (ahora «Abrir el asistente») y «Qué Rico» contaba como pregunta. Esas correcciones no tienen segunda revisión. Crítica en `.impeccable/critique/2026-12-26T07-02-44Z__src-components-sidebar-tsx.md`.

Fila «‹ Menú de Contenido»: visto en claro y oscuro a 1280 px; texto alineado a 50 px, «Nuevo chat» no se mueve, y la ida al menú y la vuelta a los chats funcionan con el foco en su sitio. `npm test` 2379 en verde. Sin revisión independiente.

Antes de subir (2026-12-26): `npm test` 2379 y `app/**/*.test.ts` 20 en verde, `tsc` limpio, `npm run build` correcto. `npm audit --omit=dev`: 33 avisos en dependencias, sin tratar aquí. Para volver atrás: `git revert` del commit; este cambio no toca la base de datos.

## Siguiente

Noeli aprobó subirlo a `main` el 2026-12-26. Pendiente aparte: aplicar `prisma/sql/contact-company-name.up.sql` en producción; sin ella, solo falla guardar una empresa escrita a mano en un contacto.
