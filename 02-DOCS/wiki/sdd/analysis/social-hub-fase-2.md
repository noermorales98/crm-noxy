---
type: analysis
title: Análisis — Social Hub, fase 2
description: Lectura cruzada de constitución, spec, plan y tareas de la fase 2 antes de escribir código.
tags: [sdd, analysis, social-hub, contenido]
timestamp: 2026-12-03T00:00:00Z
topic: sdd
slug: social-hub-fase-2
---

# Análisis — Social Hub, fase 2

**GATE: PASS** — 0 críticos, 0 altos, 1 medio (corregido), 2 bajos (anotados).

## Mapa de cobertura (spec → plan → tareas)
| AC | Criterio (resumen) | Sección del plan | Tareas | Estado |
| --- | --- | --- | --- | --- |
| 1 | carrusel de 2 a 10 | §3 `rules/format`, §6 | T101, T105, T109, T115 | covered |
| 2 | 1 u 11 imágenes se rechazan antes de subir | §6 | T101, T109 | covered |
| 3 | Reel «Procesando» → «Publicada» | §2.1, §3 | T106, T107, T115 | covered |
| 4 | el video existe mientras procesa y ya no al terminar | §2.1 | T103, T107 | covered |
| 5 | un publicado + un fallo definitivo → se borra | §0, §6 | T103, T107 | covered |
| 6 | con un destino reintentable NO se borra | §0, §6 | T103, T107 | covered |
| 7 | historia rechazada por Meta → motivo claro (decisión D2) | §2.7 | T106, T117 | covered |
| 8 | reintento tras la espera; al 3.º fallo, «Falló» y aviso | §2.3 | T102, T107 | covered (aviso añadido a T107) |
| 9 | lo incierto no se reintenta | §2.3 | T102, T107 | covered |
| 10 | dos llamadas simultáneas → una publicación | §2.1 | T108 | covered |
| 11 | acceso vencido → «Reconectar», notificación y correo, sin repetir | §2.4 | T104, T110, T115 | covered |
| 12 | huérfano > 24 h se borra, auditado | §3 | T111 | covered |
| 13 | «Publicar en redes» abre la ventana con el texto y vincula | §3 | T113, T114, T116 | covered |
| 14 | completo → «subido»; parcial no cambia | §3 | T113, T116 | covered |
| 15 | sin sesión o sin módulo → denegado | §4 | T112 | covered |

## Hallazgos
| # | Severidad | Tipo | Dónde | Conflicto | Resolver en |
| --- | --- | --- | --- | --- | --- |
| 1 | MEDIUM | Cobertura | spec «Reintento automático» ↔ T107 | el spec pide avisar al agotar los intentos y ninguna tarea lo decía | **corregido**: añadido al done-check de T107 |
| 2 | LOW | Ambigüedad | plan §2.6 | la duración del video la lee el navegador y el servidor no la comprueba; el spec no lo prohíbe, pero no está dicho en el spec | anotado; Meta rechaza y se traduce el motivo |
| 3 | LOW | Deriva menor | T117 | catálogo de ayuda de errores no tiene criterio propio en el spec; se cubre con el «motivo claro» de los AC 3, 7 y 11 | aceptado |

## Constitución
Sin conflictos: zod en entradas (#20), migración como SQL sin aplicar (#15), nada de secretos en el repo (#17), `main` desplegable por tanda, tokens que no salen. La migración no se aplica sin el OK de la dueña.

## Portadores para implementadores aislados
El plan trae §0 (constantes literales) e Interfaces en T106, T107 y T108.

```json result-envelope
{ "status": "complete", "executive_summary": "GATE PASS; 15/15 criterios cubiertos; 1 hallazgo medio corregido.", "artifact": "02-DOCS/wiki/sdd/analysis/social-hub-fase-2.md", "next_recommended": "implement", "risk": "low" }
```
