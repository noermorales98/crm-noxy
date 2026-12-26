# Asistente: respuestas con datos, gráficos, plantillas e historial

**Carril:** FTD · **Rama:** `claude/asistente-mejora-1fa8ac` · **Fecha:** 2026-12-25

## Intención

Petición de Noeli: criticar y mejorar `/assistant`, `/assistant/new` y `/assistant/:id`. Que sea inteligente, con plantillas integradas, gráficos, líneas y porcentajes, y con una lista de chats recientes mejor.

## Crítica (antes de construir): 21/40

Dos revisiones separadas: una de diseño, a ciegas, y el detector de impeccable sobre el código (89 avisos, casi todos colores y tamaños fuera del sistema).

| Área | Qué fallaba | Gravedad |
|---|---|---|
| Datos | El asistente no miraba los permisos por módulo: alguien con solo «Asistente» podía preguntar por contactos, ventas o contenido que no puede abrir. | P1 |
| Datos | Los totales de deals salían de una muestra de los 20 más recientes. | P1 |
| Datos | Las tareas vencidas, los proyectos, los cobros y las citas pasadas no llegaban al modelo, aunque los ejemplos invitan a preguntar por ellos. | P1 |
| Datos | Buscar por nombre solo miraba docs, contenido y videos; no contactos, empresas, deals ni proyectos. | P1 |
| Entrada | Había que elegir un personaje antes de preguntar. Sin caja de texto ni tareas frecuentes. | P1 |
| Respuestas | Listas, títulos y tablas sin formato: las clases `prose-*` no tienen plugin que las respalde. | P1 |
| Respuestas | Sin gráficos. Las cifras se leían en texto corrido. | P1 |
| Chat | Colores fijos: en oscuro, texto claro sobre fondo claro. Vidrio y textos de 10-11 px, prohibidos en DESIGN.md. | P1 |
| Historial | Sin búsqueda. «Ver todas» despliega toda la lista. | P1 |
| Historial | Títulos casi iguales («¿Qué…»), sin fecha. | P1 |
| Historial | Renombrar subía el chat arriba del todo, y Escape guardaba lo escrito. Los fallos eran silenciosos. | P2 |
| Chat | El scroll arrastra mientras se lee; detener un chat nuevo lo deja fuera de la lista; no se puede escribir mientras responde; el menú «/» no tiene teclado; aparecía «key 1 → key 2» bajo las respuestas. | P2 |


## Alcance

Dentro: las tres pantallas, la lista de chats recientes, lo que recibe el modelo y las programaciones del asistente.
Fuera: la burbuja flotante, los modelos y sus claves, fijar chats entre dispositivos (pide migrar la base) y la Bóveda, que el asistente nunca lee.

## Cómo quedó

- **Datos:** cada persona pregunta solo por los módulos que puede abrir y por su organización. Los totales se calculan sobre todos los registros.
- **Gráficos:** el modelo escribe solo el nombre de la serie (`{"dataset":"ventas_mes"}`). El servidor calcula los números (`assistant-dataset-loader.ts`). Hay 13 series, en líneas, barras, porcentajes y avance. Cada una se puede ver como tabla.
- **Plantillas:** 15, en cuatro áreas. No repiten las habilidades: esas salen aparte, en «Tus habilidades».
- **Historial:** búsqueda por título, agente y contenido; grupos por mes; fecha cuando dos títulos se repiten; avisos con «Reintentar».
- **Chat:** se puede escribir mientras responde, detener, reintentar sin duplicar y leer hacia arriba sin que la pantalla salte.

## Lista

- [x] Permisos y cifras exactas — prueba: `assistant-datasets.test.ts`, `assistant-dataset-loader.test.ts`, `ai-agents.test.ts`
- [x] Nadie ve datos de otra organización — prueba: `assistant-dataset-loader.test.ts` y revisor de seguridad
- [x] Un gráfico mal formado no rompe el chat — prueba: `assistant-datasets.test.ts` y pantalla con bloques rotos
- [x] Plantillas — prueba: `assistant-templates.test.ts`
- [x] Lista de chats — prueba: `assistant-conversation-list-state.test.ts` y pantalla
- [x] Reintentar — prueba: `assistant-stream-lifecycle.test.ts`
- [x] Pantallas a 1280 y 390 px, en claro y oscuro, con datos inventados

## Revisión independiente

`rsc risk` contra `main`: nivel 1. Dos revisores, uno de seguridad y otro de fallos. Nada bloqueante.

Arreglado: un 0 % real salía como «sin datos»; un reintento fallido borraba la respuesta buena; subir un poco devolvía abajo; una petición rápida podía enviarse con el hueco sin llenar; las programaciones no miraban los permisos actuales en las alertas.

## Pruebas

- `npm test`: 2342 bien, junto con `main`, 0 mal. Pruebas de `app/`: 19 bien, 0 mal. Tipos y `next build` correctos.
- Altos medidos dentro de `.noxy-product-frame`: 40 px en ordenador y 44 en teléfono. La entrada cabe sin scroll en 1280 × 800.

No ejecutado:
- Una respuesta de un modelo real: las pantallas simulan el servidor.
- Las consultas nuevas contra una base real: se prueban con una base simulada.
- Las programaciones con permisos retirados: revisadas por código, sin prueba propia.
- La pantalla con sesión en `localhost:3000`.

Volver atrás: `git revert` de la fusión. No hay migraciones.

## Sigue

Que Noeli lo mire y decida si se junta con `main`. Aparte:
- Fijar chats en la base, para verlos fijados en todos los dispositivos.
- Las imágenes remotas en las respuestas se cargan sin preguntar (ya pasaba antes).
- El botón de enviar carga archivos de `qclay.design` (ya pasaba antes).

Relacionado: [[botones-mismo-alto]]
