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

