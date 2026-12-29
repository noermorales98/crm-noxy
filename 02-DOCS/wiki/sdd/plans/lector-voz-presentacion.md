---
type: plan
title: Plan — Lector con voz y presentación en Documentos
slug: lector-voz-presentacion
status: approved
spec: ../specs/lector-voz-presentacion.md
timestamp: 2026-12-29T12:00:00Z
topic: sdd
---

# Plan — Lector con voz y presentación en Documentos

> La dueña aprobó la spec y el boceto el 2026-12-29 («Apruebo, constrúyelo. La voz me vale y se oye en la llamada») y pidió plan, código y pruebas seguidos.

## 0. Global constraints
- Solo la voz del navegador. Sin dependencias nuevas, sin cambios en la base de datos, sin tocar rutas públicas.
- Un cambio toca solo su frase: el resto del Markdown queda idéntico.
- Leer nunca escribe en el documento.
- A pantalla completa no se ve nada del CRM fuera del lector.
- Texto visible en español; teclado, foco visible, contraste AA y 375 px sin desplazamiento horizontal.

## 1. Context & constraints
- El texto es Markdown y ya existe quien cambia una frase sin romper el formato (`applySuggestionToContent`), quien guarda con aviso de choque e historial, y una revisión de sugerencias con notas ancladas. Se reutilizan.
- El índice que sitúa una frase rechaza textos de más de 400.000 letras; la spec pide 500.000. Por eso se trabaja sobre el bloque de la frase, no sobre el documento entero.
- Leer 500.000 letras de Markdown tarda unos 180 ms (medido): no hace falta otro hilo.

## 2. Architecture
```text
Markdown ──► guion (puro): partes y frases ──► reproductor (puro, voz inyectada)
                    │                               │
                    │                     estado: frase, palabra, en marcha
                    ▼                               ▼
          cambiar una frase (puro)      barra de escucha  ◄──►  presentación
                    │                               │
     guardado del editor / carpeta          notas ──► ruta privada de sugerencias
```
**Decisión principal: el guion y el reproductor no conocen la pantalla ni el navegador.** La voz entra por parámetro, así que pausa, repetición, avance y fallos se prueban sin sonido. La barra y la presentación son dos vistas del mismo estado: pasar de una a otra no pierde el sitio.

## 3. Interfaces & contracts
```text
guion(título, markdown) -> { frases[], partes[] }
  - frase: lo que se ve, lo que se dice (misma longitud), su bloque y si se puede cambiar
cambiarFrase(markdown, frase, texto) -> { markdown } | motivo     - vacío = quitarla
reproductor: leer · pausar · ir(n) · estado                       - al seguir, repite la frase
notas.crear(org, documento, autor, frase, texto) -> nota | NoExiste
  - ligada a la frase si el texto del servidor es el mismo; si no, solo si es única
```

## 4. Data model & flow
Sin tablas nuevas. Una nota es una sugerencia de tipo comentario. Voz, velocidad, tamaño y punto donde se dejó viven en el navegador.

## 5. Testing strategy
- **Unidad:** guion (símbolos, enlaces, listas, tablas, figuras, partes, 500.000 letras), cambio de frase, reproductor con voz falsa, orden de voces, retomar.
- **Contrato:** la ruta de notas exige sesión y permiso, filtra por organización y valida la entrada.
- **Navegador:** recorrido de los criterios de pantalla a 1280 y 375 px, solo teclado. El sonido lo confirma la dueña.

## 6. Sequencing & dependencies
| ID | Tarea | Criterio | Riesgo | Done-check | Depende |
| --- | --- | --- | --- | --- | --- |
| T001 | Guion y cambio de frase | símbolos, partes, vacío, cambio, 500.000 letras | 1 | `node --test src/lib/kb-reader-script.test.ts` | — |
| T002 | Reproductor, voces y memoria del equipo | empezar, espacio, sin voces, retomar | 1 | `node --test src/lib/kb-reader-player.test.ts` | — |
| T003 | Ruta para crear notas del equipo | nota ligada, fallo de red | 1 | `node --test src/lib/kb-reader-note.test.ts` | — |
| T004 | Barra, presentación y corrección | presentación, teclado, 375 px | 1 | recorrido en navegador | T001–T003 |
| T005 | Conectar al editor y a la carpeta | selección, carpeta con tres documentos, historial | 1 | recorrido en navegador | T004 |

## 7. Risks & open decisions
1. **La voz se corta o no arranca.** Se lee frase a frase, las largas se parten, y si una frase termina sin tiempo de haber sonado se para y se avisa.
2. **Marcar la frase en el documento** sin tocar su HTML depende del resaltado del navegador; donde no exista, la escucha funciona sin marca.
3. **Una nota del equipo la ve quien tenga un enlace para comentar**, como cualquier sugerencia pendiente. Se dice al escribirla.
4. **Reversión:** quitar los commits; no hay datos que deshacer.

## Análisis previo (2026-12-29)
Los 18 criterios de la spec tienen tarea. Sin contradicciones con la constitution ni con decisiones anteriores. La tarea T003 no toca `app/api/public/**`.
