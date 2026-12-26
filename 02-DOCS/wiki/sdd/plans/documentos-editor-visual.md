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

> Cubre la **entrega 1 (Orden)** y, desde §8, la **entrega 2 (Editor)**. La 3 se planifica cuando la dueña pruebe la 2.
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

---

# Entrega 2 — Editor

> La dueña la pidió el 2026-12-26: «Haz el paso 2 y luego detente».

## 8. Restricciones
- El texto guardado sigue siendo Markdown. Abrir no escribe nada.
- Un bloque que nadie toca se guarda con sus caracteres originales. Un bloque que el editor no sabe representar se enseña y se conserva entero.
- Imagen: PNG, JPG, WebP o GIF, hasta 4 MB (4 194 304 bytes). El tipo se decide por el contenido del archivo, no por su nombre. SVG no: puede llevar código.
- Solo estilos de Noxy: ni tipo, ni tamaño, ni color de letra.
- Gráficos, recuadros y diagramas son de la entrega 3: el menú no los anuncia.

## 9. Arquitectura
```text
Markdown ──► leer (bloques + texto original) ──► documento del editor
   ▲                                                   │ escribir
   └── escribir: bloque intacto → original ◄───────────┘
                 bloque tocado  → Markdown nuevo
Imagen ──► tabla propia ──► ruta del CRM (sesión) · ruta del enlace · ruta del proyecto público
```
**Decisión principal: ProseMirror con lectura y escritura propias**, en vez de un editor completo ya montado. Los conversores habituales reescriben el documento entero y no cumplen «sin cambiar un carácter». Una guarda comprueba cada bloque al abrir: si al escribirlo y volverlo a leer no sale lo mismo, pasa a ser un bloque intocable. A cambio se añaden 12 paquetes pequeños de un mismo autor, con licencia MIT.

**Imágenes en la base de datos**, como los adjuntos del correo. No hace falta contratar nada, y al eliminar la página se van con ella. A cambio, la base crece.

**Se conserva la caja de Markdown** como «Editar en Markdown» del menú: es la salida para los bloques que el editor no sabe editar.

## 10. Contratos
```text
leer(markdown) -> documento + bloques originales
escribir(documento, originales) -> markdown       - leer y escribir sin cambios devuelve lo mismo, carácter a carácter
imagen.guardar(org, página, bytes, nombre) -> { id, ruta } | motivo
imagen.copiar(org, página, id) -> { id, ruta }    - pegar en otra página copia la imagen
imagen.ver(org, id)                               - sesión con permiso de Docs
imagen.verPública(página ya autorizada, id)       - solo si es de esa página
```

## 11. Datos
Tabla nueva `KbImage`: organización, página, tipo, tamaño y contenido. Se borra con la página. Se aplica con SQL antes de desplegar; quitarla borra las imágenes subidas.

## 12. Pruebas
| Criterio | Nivel |
| --- | --- |
| Abrir y cerrar no cambia nada; editar otro párrafo conserva lo raro | unidad: juego de documentos y ediciones al azar |
| Pegar desde Google Docs, Word y Notion | unidad (limpieza) + navegador con HTML real de cada uno |
| Formato visible, tabla, `/`, teclado, 375 px | navegador |
| Imagen: tipos, tope, organización, enlace apagado | unidad + integración |
| Imagen en PDF y en Notion | unidad + navegador |

## 13. Tareas de la entrega 2
| Tarea | Qué | Depende | Riesgo | Hecho cuando |
| --- | --- | --- | --- | --- |
| T201 | Leer y escribir Markdown sin pérdidas | — | 1 | juego de documentos y azar en verde |
| T202 | Imágenes: tabla, guardar, ver y rutas públicas | — | 2 | unidad e integración en verde |
| T203 | La hoja: formato, atajos, `/`, tablas, pegar | T201 | 1 | recorrido en navegador |
| T204 | Montarla en Docs y en el enlace de edición | T202, T203 | 2 | recorrido en navegador |
| T205 | Imágenes en PDF y Notion | T202 | 1 | unidad y PDF abierto |
| T206 | Control completo y revisión | todas | 2 | pruebas, tipos, estilo, compilación y tres revisores |

## 14. Riesgos
1. **Perder o cambiar texto al guardar.** Originales por bloque, guarda al abrir, pruebas al azar, y el historial que ya existe.
2. **Imagen vista por quien no debe.** La ruta pública exige que la imagen sea de una página que ese enlace abre ahora.
3. **Desplegar sin el SQL.** Solo fallarían las imágenes; el texto seguiría funcionando.
4. **Base de datos más grande.** Tope de 4 MB por imagen.

# Entrega 3 — Visual

## 15. Idea
Todo sigue siendo Markdown que se entiende fuera de Noxy. El dibujo se calcula una sola vez, como una lista de formas (líneas, cajas, textos), y la misma lista se pinta en pantalla (SVG) y en el PDF (trazos, no una foto).

| Pieza | Cómo se guarda | Fuera de Noxy |
| --- | --- | --- |
| Recuadro | cita con `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` o `[!CAUTION]` | GitHub lo dibuja; en otros sitios se lee como cita |
| Gráfico | bloque `grafico`: tipo, título y una tabla de dos columnas | se lee como tabla |
| Diagrama | bloque `mermaid`, solo pasos y flechas | GitHub y Notion lo dibujan |

**Decisión principal:** sin librería de gráficos ni de diagramas. Las conocidas pesan más que el editor entero y ejecutarían texto de terceros en los enlaces públicos.
**Lo que no se reconoce entero** (otro tipo de diagrama, una tabla de más columnas, un dato que no es número) se queda como código, sin tocar.

## 16. Contratos
```text
leerVisual(lenguaje, texto) -> gráfico | diagrama | nada      - nada = sigue siendo código
escribirGráfico(gráfico) / escribirDiagrama(diagrama) -> texto - leer lo escrito da lo mismo
escena(visual, ancho) -> { ancho, alto, formas }              - pura; la pintan la pantalla y el PDF
recuadro(cita, texto original) -> clase + contenido | nada    - `\[!NOTE]` escrito por alguien no es un recuadro
```

## 17. Tareas de la entrega 3
| Tarea | Qué | Depende | Riesgo | Hecho cuando |
| --- | --- | --- | --- | --- |
| T301 | Leer y escribir las tres piezas | — | 1 | unidad: ida y vuelta, raros intactos, azar |
| T302 | Calcular los dibujos | T301 | 1 | unidad: nada se sale ni se pisa, 330 y 700 px |
| T303 | Verlos en la lectura, por enlace, en el PDF y en Notion | T302 | 2 | unidad y navegador |
| T304 | Ponerlos y cambiarlos en el editor | T301–T303 | 1 | navegador, teclado y 375 px |
| T305 | Control completo y revisión | todas | 2 | pruebas, tipos, estilo, compilación, revisores |

## 18. Riesgos
1. **Un diagrama de otra herramienta pierde detalles al editarlo.** Solo se abre para editar si se entendió entero.
2. **Textos largos se salen.** Se parten por palabras con un ancho calculado con margen; se prueba con textos largos.
3. **Enlace público.** No se añade ninguna ruta ni permiso; el contenido se pinta como texto, nunca como HTML.

Volver atrás: quitar el commit. Los documentos siguen siendo Markdown y las piezas se verían como cita, tabla en código y código.
