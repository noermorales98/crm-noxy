---
author: Noeli
branch: asistente-input-movil
status: done
---

# Input del chat más abajo en el móvil

## Intent
En `/assistant/:id`, con el CRM instalado como web app, el input quedaba lejos del borde inferior. El hueco de la barra de inicio del iPhone (34 px) se sumaba dos veces, en `DashboardShell` y en el input, más 12 px de margen: 80 px vacíos.

## Scope
- `DashboardShell.tsx`: el hueco se pone solo aquí, con la misma medida que la barra inferior: 22 px con barra de inicio y 8 px sin ella. En ordenador, 0.
- `assistant-chat.module.css`: el input ya no suma margen inferior en móvil y tableta.
- `ChatInput.tsx`: el aviso pasa a «Revisa toda la información de IA», igual para todos los agentes.

## Checklist
- [x] Hueco contado una sola vez, con prueba.
- [x] Aviso corto, con prueba.

## Límites
- La carcasa también se aplica a `/assistant/new`: su contenido gana 12 px abajo en la web app.
- No se ha visto en un iPhone con la web app instalada.

## Evidence
- Medido a 375×812 en un chat real, simulando en la página los valores nuevos y la barra de inicio de 34 px: el hueco bajo el aviso pasa de 80 a 22 px en la web app y de 12 a 8 px en el navegador. La caja baja 74 y 20 px. El aviso pasa de dos líneas a una.
- Pruebas: 2464 pasan en `src` (23 omitidas) y 22 en `app`, 0 fallan. La prueba del hueco falla si vuelve el margen anterior.
- `tsc` y `eslint` sin errores. `next build` y auditoría de seguridad: no ejecutados.

## Next
Unir `asistente-input-movil` a `main`, desplegar y mirarlo en el iPhone.
