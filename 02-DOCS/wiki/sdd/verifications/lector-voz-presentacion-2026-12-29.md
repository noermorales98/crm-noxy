---
type: verification
title: Verificación — lector-voz-presentacion — 2026-12-29
description: Evidencia del lector con voz, la presentación, la corrección en la frase y el salto a la palabra.
tags: [sdd, verification]
timestamp: 2026-12-29T07:00:00Z
topic: sdd
slug: lector-voz-presentacion
source_state: 1a959fea (clean en src y app)
---

# Verificación — lector-voz-presentacion — 2026-12-29

## Control
- `npm test`: 2612 en verde, 0 fallos, 24 saltadas. `tsc`: 0 errores. `eslint`: 477 errores en todo el proyecto (tope 621), ninguno en lo nuevo. `next build`: compila. Sin dependencias nuevas.
- `npm audit`: 33 avisos que ya estaban; no se tocó `package.json`.

## Criterios
Comprobados en el navegador, con base local, datos de prueba y una voz simulada:
- [x] Escuchar desde la primera frase, desde el texto elegido y desde una parte; retomar donde se dejó.
- [x] Documento vacío: «Escuchar» desactivado.
- [x] Carpeta con tres documentos, en orden y cada uno como parte.
- [x] Presentación: todo en gris y la frase que suena en negro. En una tabla se marca la fila y la pantalla la sigue.
- [x] Corregir sobre la frase, con Intro para guardar. Intro repetido no toca otra frase igual.
- [x] Doble clic y clic derecho: palabra elegida en párrafo, negrita, lista, tabla, tabla dentro de una cita y tras una imagen; también desde una carpeta.
- [x] Nota ligada a su frase; fallo de red sin perder lo escrito; choque con otra persona sin pisar su texto, con aviso si la frase está repetida.
- [x] Historial con el texto anterior. Aviso sin voces en español y avance a mano.
- [x] Espacio pausa y repite la frase, también tras pulsar en el documento. Escape y Tab dentro de la presentación.
- [x] 375 px sin desplazamiento horizontal. Documento de 500.000 letras: se abre en la frase 6032 con 500 frases dibujadas.
- [x] Sin símbolos ni direcciones al leer: `kb-reader-script.test.ts`.

## Capas no ejecutadas
- **SUSTITUIDA** — sonido: se probó con una voz simulada. No detecta fallos de la voz real; la dueña oyó la suya con el boceto, no con esta versión.
- **SUSTITUIDA** — pantalla completa: el panel de pruebas no la permite y se probó ocupando la ventana. No detecta fallos de la pantalla completa real.
- **HERRAMIENTA-AUSENTE** — que el equipo no se duerma, Safari, y el doble toque en un teléfono real: no se probó nada.

## Hallazgos descartados
- Ninguno.

## Vuelta atrás
- `git revert 1a959fea 81a2cd91 752082f2 3d1f73c1`. Sin cambios en la base de datos.

## Veredicto: FAIL por el control estricto
El código pasa, pero faltan dos comprobaciones que solo se pueden hacer en un equipo real: sonido y pantalla completa.
