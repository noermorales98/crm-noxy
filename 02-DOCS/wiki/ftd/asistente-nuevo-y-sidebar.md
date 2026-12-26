---
author: Noeli
branch: main
status: in-progress
---

# Asistente: «Nuevo» siempre abre un chat y la barra enseña los chats primero

## Intención

Petición de Noeli (2026-12-26): «Nuevo» funciona una vez y luego no responde; criticar y simplificar la barra lateral en `/assistant/new`, porque los chats quedan hasta abajo.

**Causa del fallo.** Tras la primera respuesta, el chat cambia la dirección con `history.replaceState`, sin cambiar de pantalla. Para Next seguía siendo la pantalla «new»: pulsar «Nuevo» cambiaba la dirección, pero dejaba el chat anterior a la vista, y lo siguiente que se escribía se guardaba en ese chat.

## Crítica de la barra

| Qué fallaba | Ahora |
|---|---|
| Siete pantallas de Contenido antes de los chats: el primero empezaba a 520 px de 810. | En el asistente la barra enseña solo los chats. Pulsar la pestaña «Contenido» enseña su menú. |
| Dos buscadores casi iguales, uno encima del otro. | El de chats es una lupa junto a «Nuevo chat» y se abre al tocarla. |
| «Nuevo» no decía qué crea. | «Nuevo chat». |
| «Recientes» repetía otra lista de historial debajo del historial. | No sale en el asistente. |
| Líneas arriba y abajo para encajar una lista dentro de otra. | Sin líneas: ya no hay lista dentro de lista. |
| Solo 8 chats antes de «Ver todas». | 15, porque ahora caben. |

## Alcance

Dentro: pantalla de chat nuevo y barra lateral de escritorio en `/assistant`.
Fuera: el riel contraído, el menú del teléfono y mover el Asistente a otra sección.

## Lista

- [ ] «Nuevo» abre un chat vacío siempre: tras una respuesta, mientras responde y con un agente
- [ ] Volver atrás a un chat recién creado enseña ese chat, no una pantalla vacía
- [ ] Barra con los chats arriba, y el menú de Contenido a un clic
- [ ] Pruebas, tipos y revisión

## Pruebas

## Siguiente

Hacer el cambio y medirlo en `localhost:3000`.
