---
type: plan
title: Plan — Documentos con editor visual
slug: documentos-editor-visual
status: approved
spec: ../specs/documentos-editor-visual.md
timestamp: 2026-12-26T12:00:00Z
topic: sdd
---

# Plan — Documentos con editor visual

> Cubre la **entrega 1 (Orden)**. Las entregas 2 y 3 se planifican cuando la dueña pruebe esta.
> La dueña aprobó la spec y el boceto el 2026-12-26 («Apruebo») y pidió planificar y programar la entrega 1 sin parar entre medias.

## 0. Global constraints
- Papelera: 30 días. Subida: 20 archivos por tanda, 1 MB (1 048 576 bytes) por archivo. Plazo de «Deshacer»: el actual, 7 s.
- Nada de lo borrado sale en listas, búsqueda, clientes, asistente, conexiones externas, enlaces compartidos, proyectos públicos ni Notion.
- Las notas privadas de Granola no se leen en ningún momento al guardar una reunión.
- Cada consulta filtra por organización. Toda entrada externa se valida con zod.
- Sin dependencias nuevas. Texto visible en español.

## 1. Context & constraints
- Docs vive en una sola tabla de páginas en árbol; unos 40 sitios la leen. El riesgo es olvidar uno.
- «Compartido» incluye los proyectos públicos (spec §What it must respect). Hoy el aviso no los cuenta.
- Producción recibe el esquema por SQL a mano (`prisma/sql`), antes de desplegar.

## 2. Architecture
```text
Pantallas (inicio, carpeta, árbol, ficha de cliente, cita)
   │
   ├─ subir ──► lector de archivos (puro) ──► sugerir carpeta ──► crear página
   ├─ borrar ─► papelera (borrar · recuperar · eliminar · caducar)
   └─ cita ───► guardar nota como documento ──► carpeta Reuniones
                         │
                 tabla de páginas (con marca de borrado)
```
**Decisión principal: borrado con marca en la misma tabla**, no una tabla aparte. Conserva historial, relaciones y sugerencias sin copiarlos. A cambio, cada lectura debe excluir lo borrado; lo vigila una prueba que recorre el código y falla si una consulta no lo dice.

**Sugerencia de carpeta sin IA externa:** reglas y parecido de palabras. Es inmediata, no manda el texto a nadie, no gasta créditos y siempre puede decir por qué.

## 3. Interfaces & contracts
```text
papelera.borrar(org, página, conContenido) -> { borradas } | NoExiste
  - sin contenido: lo de dentro sube al sitio de la carpeta, en su orden
  - apaga los enlaces compartidos de todo lo borrado
papelera.recuperar(org, raíz) -> { destino } | NoExiste      - vuelve el lote entero; sin sitio, al inicio
papelera.eliminar(org, raíz) -> { eliminadas }               - solo lo que ya está en la papelera
papelera.listar(org) -> lotes de menos de 30 días
papelera.caducar() -> cuántas                                - la llama la tarea diaria que ya existe
sugerir(documento, carpetas, clientes) -> { carpeta, motivo } | nada     (función pura)
leerArchivo(nombre, bytes) -> { título, texto } | motivo                 (función pura)
reuniones.guardar(org, nota) -> { documento, nuevo } | EnPapelera | NoExiste
  - idempotente por nota, también con dos peticiones a la vez
```

## 4. Data model & flow
Cinco columnas nuevas, nulas por defecto, en la tabla de páginas: fecha de borrado, raíz del lote, nota de origen (única por organización), cita de origen y clave de carpeta especial. La marca se pone sobre la carpeta y su contenido con la misma raíz: así se recupera junto lo que se borró junto. Reversión: quitar las columnas; antes hay que vaciar o recuperar la papelera, o lo borrado reaparecería.

## 5. Testing strategy
| Criterio | Nivel |
| --- | --- |
| Subir, título, topes, archivos no válidos | unidad (lector) + navegador |
| Carpeta sugerida, empates y sin parecido | unidad, juego de ejemplos |
| Conservar, borrar todo, recuperar, caducar, enlaces apagados | integración con MySQL desechable |
| Nada borrado se lee | prueba de contrato sobre el código + integración |
| Aviso con proyecto público | unidad + integración |
| Reuniones: sin privadas, sin duplicar, en papelera, permisos | integración + contrato |
| Cliente con sus documentos | navegador |
Las pruebas de integración usan una base temporal; nunca la de la dueña ni producción.

## 6. Sequencing — tareas de la entrega 1
| Tarea | Qué | Depende | Riesgo | Hecho cuando |
| --- | --- | --- | --- | --- |
| T101 | Columnas, SQL de ida y vuelta | — | 2 | se aplica y se revierte en una base temporal |
| T102 | Papelera y lecturas sin lo borrado | T101 | 2 | integración y contrato en verde |
| T103 | Ventana de borrado y pantalla Papelera | T102 | 1 | recorrido en navegador |
| T104 | Visible por proyecto público | T101 | 2 | unidad en verde |
| T105 | Lector de archivos y sugerencia | T101 | 1 | unidad en verde |
| T106 | Ventana de subida, arrastrar y sugerencia al documento suelto | T104, T105 | 1 | recorrido en navegador |
| T107 | Documentos en la ficha del cliente | T101 | 1 | recorrido en navegador |
| T108 | Guardar una nota en Reuniones | T102, T104 | 2 | integración y navegador |
| T109 | Control completo y revisión | todas | 2 | pruebas, tipos, estilo, compilación y tres revisores |

## 7. Risks & open decisions
1. **Una lectura olvidada enseña algo borrado.** Prueba de contrato sobre todo el código.
2. **Desplegar antes de aplicar el SQL rompe Docs.** El SQL es aditivo: se aplica primero, y el código viejo sigue funcionando con él.
3. **Sugerencias malas.** Umbral alto y silencio ante la duda; la persona decide siempre.
4. **La revisión humana de rutas públicas (P19)** queda pendiente de la dueña antes de desplegar.
