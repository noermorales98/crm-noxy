# Pendientes tras «Hoy» en Inicio

Creada: 2026-12-18. Se avanza paso a paso, en este orden. Al terminar un paso se marca `[x]` y se anota la prueba que lo demuestra.
Origen: cola de decisiones de [inicio-hoy](sdd/progress/inicio-hoy.md), [critique 27/40](../../.impeccable/critique/2026-12-18T19-00-00Z__app-page-tsx.md) y el audit 13/20.

## 1. Fallos y decisiones de la cola
- [x] **Q3 · Fechas de tareas un día antes** en la barra lateral, la pantalla de Tareas y las tareas de proyecto (también la vista pública). Hecho 2026-12-18, verificado en navegador con la BD local. Detalle: [ftd/tareas-fecha-sin-desfase](ftd/tareas-fecha-sin-desfase.md).
- [x] **Q1 · Renombrar etiquetas de cifras**: Campañas activas, Proyectos en curso, Tareas pendientes, Clientes en Bóveda, Seguimientos vencidos. Hecho 2026-12-18. Detalle: [ftd/etiquetas-cifras-inicio](ftd/etiquetas-cifras-inicio.md).
- [x] **Q2 · Línea base de eslint** en la constitución: 572 → 621 errores (v1.0.2, 2026-12-18). Aprobado por ti. Aparte, la de tsc (52) también está desfasada: se mide 0. Pendiente de tu decisión.

## 2. Arreglos técnicos del audit (13/20)
Informe: [audit 2026-12-18](../../.impeccable/audit/2026-12-18T16-36-17Z__app-page-tsx.md). Estado contrastado con el código el 2026-12-18. Un lote a la vez, cada uno con FTD (test primero donde hay lógica, revisor, controles).

- [x] **#11** PATCH en cada carga: cerrado por «Hoy» (T009), verificado con 0 PATCH.
- [x] **Lote A · Accesibilidad de Inicio** (hecho 2026-12-18, verificado con teclado; detalle en [ftd/inicio-a11y-lote-a](ftd/inicio-a11y-lote-a.md)) (#1 panel «Agregar al dashboard» como diálogo con Escape y foco, #2 vista previa fuera del orden de Tab, #3 instrucciones de arrastre en español, #4 enlace «Saltar al contenido»).
- [x] **#15** botón de quitar dentro del tirador: ya no aplica; tras la reescritura del modo edición (T009) «Mover» y «Quitar» son hermanos en `DashboardGrid.tsx`.
- [x] **Lote B · Controles** (#14 pestañas con semántica de tablist, #16 tres «Ver todo» con el mismo nombre, #17 revisar texto de estados de pago; el badge «ACTIVO» ya no está en el código). (hecho 2026-12-18; [ftd/inicio-controles-lote-b](ftd/inicio-controles-lote-b.md))
- [x] **Lote C · Rendimiento** (#5 consultas sin límite en `dashboardData.ts`, #9 Google Calendar bloquea la carga, #10 consultas repetidas por carga, #12 /api/kb y sync de correo). (hecho 2026-12-18, build en verde; [ftd/inicio-rendimiento-lote-c](ftd/inicio-rendimiento-lote-c.md))
- [x] **Lote D · Monedas** (#6 MRR, ingresos y pagos suman monedas distintas). Necesita decidir cómo se muestra. (hecho 2026-12-18 fusionado en main (22ec1cd); [ftd/inicio-monedas-lote-d](ftd/inicio-monedas-lote-d.md))
- [x] **Lote E · Colores** (#13 colores fijos que no siguen el tema, ~90 en `dashboardWidgets`). (hecho 2026-12-18 fusionado en main (b71fb4f); [ftd/inicio-colores-lote-e](ftd/inicio-colores-lote-e.md))
- [x] **Lote F · Móvil y capas** (#7 burbuja de IA sobre el botón de edición, #8 Personalizar en móvil; ver F11 de la critique). (hecho 2026-12-18 fusionado en main (75d87c2); [ftd/inicio-movil-lote-f](ftd/inicio-movil-lote-f.md))
- [x] **P3 (#18–#25)**: cerrados en el polish final. #18/#19 los cubrieron los lotes H y G, #20 es F16, #21 y #24 no eran defectos (ver FTD), #22, #23 y #25 arreglados ([ftd/inicio-pulido](ftd/inicio-pulido.md)).

## 3. Lo que queda de la critique (27/40)
- [x] F20 · Con 6 cifras la franja deja media fila vacía (Lote H; [ftd/inicio-cifras-lote-h](ftd/inicio-cifras-lote-h.md)).
- [x] F21 · Demasiado rojo en «Hoy». (Lote G; [ftd/inicio-hoy-acabado-lote-g](ftd/inicio-hoy-acabado-lote-g.md))
- [x] F22 · Columna de acciones de «Hoy» desalineada. (Lote G; [ftd/inicio-hoy-acabado-lote-g](ftd/inicio-hoy-acabado-lote-g.md))
- [x] F24 · En móvil los títulos se cortan. (Lote G; [ftd/inicio-hoy-acabado-lote-g](ftd/inicio-hoy-acabado-lote-g.md))
- [x] F4 · Cifras de dinero en USD fijo (cubierto por el Lote D).
- [x] F11 · No se puede personalizar Inicio en móvil (cubierto por el Lote F).
- [x] F23 · Sin total ni «Ver todo» en «Hoy». (Lote G; [ftd/inicio-hoy-acabado-lote-g](ftd/inicio-hoy-acabado-lote-g.md))
- [x] F27 · Sin «Reintentar» si falla la carga. (Lote G; [ftd/inicio-hoy-acabado-lote-g](ftd/inicio-hoy-acabado-lote-g.md))
- [x] F25 · La etiqueta de la cifra se lee dos veces (Lote H). F26 · tamaños 15/28 px (Lote H).
- [x] F9 · estado de guardado visible y reintentable; F10 · Deshacer al quitar y controles sin tapar el título; F18 · margen para la burbuja (Lote I; [ftd/inicio-edicion-lote-i](ftd/inicio-edicion-lote-i.md)).
- [x] F8 · el widget de agenda ya no repite las piezas de contenido y se titula «Agenda» ([ftd/inicio-agenda-f8](ftd/inicio-agenda-f8.md)).
- [x] F13 · «MRR clientes» → «Ingreso recurrente»; F14 · «Personalizar» con `<Button>`; F16 · `EmptyState` muerto borrado ([ftd/inicio-menores-f13-f17](ftd/inicio-menores-f13-f17.md)).
- [ ] F15 · acción en línea por tipo en widgets de lista, y F17 · contexto de cada cifra: aparcados, piden decisión de diseño.
- [x] Resto P3 (#18–#25): ver arriba.

## 4. Cierre
- [x] `/impeccable polish` sobre Inicio ([ftd/inicio-pulido](ftd/inicio-pulido.md)).
- [x] Repetir el audit (2026-12-19): **14/20** (antes 13/20), P0 0 · P1 0 · P2 6 · P3 7. Informe: [audit 2026-12-19](../../.impeccable/audit/2026-12-19T17-03-23Z__app-page-tsx.md). Theming 2→3; el resto igual.
- [ ] Repetir la critique y anotar la nota nueva aquí (la última fue 27/40).

## 3b. Lo que queda del audit 14/20
- [ ] `/impeccable optimize`: `followUpDeals` sin límite, cascada y esperas del SSR, cargar `@hello-pangea/dnd` solo al editar, render extra en `DashboardCustomizer`.
- [ ] `/impeccable harden`: «Próximas citas» cuenta citas canceladas; reordenar pestañas con Subir/Bajar y ayuda en español; saludo con la zona de la organización.
- [ ] `/impeccable extract`: `IconButton`, clase de diálogo compartida y `Badge` → `Chip`.
- [ ] `/impeccable distill`: borrar `greetingSummary`, `summarizeWork` y `mergeWidgets` si nadie los usa.
- [ ] `/impeccable polish`: foco doble en cifras, dos tabulaciones por fila de «Hoy», `transition-all`, títulos de bloque truncados al 200 % de texto.

## 5. Tuyo (no lo hago yo)
- [ ] Push de `main` a GitHub (despliega en Vercel; incluye lo de otras sesiones).

## 6. Menores
- [ ] Registro del día: `02-DOCS/raw/worklog/2026-12-18-inicio-hoy.md`.
- [ ] La BD local es una copia del 2026-12-18; repetir la copia si hacen falta datos frescos.

## Vistas editables (`inicio-vistas`, 2026-12-19)
- [x] Spec, plan y tareas T001–T008 en la rama `inicio-vistas` (local). Ledger: [progress](sdd/progress/inicio-vistas.md); verificación: [informe](sdd/verifications/inicio-vistas-2026-12-19.md).
- [ ] T009 cierre: revisión de cierre de toda la rama, `decisions.md` y wiki al día.
- [ ] Tu aprobación para fusionar (tier 2: esquema y permisos) y aplicar `prisma/add_dashboard_views.sql` en producción ANTES de desplegar.
- [ ] Probar en un móvil real (la emulación de 375 px del panel recorta) y con dos pestañas a la vez.
- [ ] Decidir: crear una vista la abre sola (Q5); eslint da 627 errores frente a la línea base de 621 (Q7).

## Tras fusionar las vistas (2026-12-20)
- [x] eslint: con el comando de la constitución (`npx eslint app src auth.ts auth.config.ts middleware.ts`) hay 581 errores (antes 620, línea base 621). Los 627 que se vieron antes venían de otro comando que contaba `.claude`, `.rsc` y `scripts`. Quedan solo `no-explicit-any` (581, en cientos de archivos). Commit `035f56b`. La constitución sigue diciendo 621: bajarla a 581 es una enmienda que decides tú.
- [x] `/impeccable critique` de Inicio con las vistas: **23/40** (P0 0 · P1 4 · P2 19 · P3 9), snapshot `.impeccable/critique/2026-12-20T01-01-05Z__app-page-tsx.md`. Anteriores: 22, 27, 27, 25.
- [x] Los 4 P1 de la crítica (F1–F4), hechos 2026-12-20 en `621decf`; detalle y evidencia en [ftd/inicio-critique-p1](ftd/inicio-critique-p1.md). F35 era el indicador de desarrollo de Next, no un defecto.
- [x] F6, F7, F8 (`cb1e90d`) y F9, F11 y los textos de F10 (siguiente commit), con evidencia en [ftd/inicio-critique-p1](ftd/inicio-critique-p1.md).
- [x] Modo edición: F12, F14 (flechas), F16, F17 y F30. Quedan F13 y F15, que son decisiones de diseño.
- [x] «Hoy» y puntos: F21 (cabecera con atrasadas / para hoy / más) y F20 (puntos solo donde significan). Queda F22 (agrupar por clienta) como decisión.
- [x] F22 (agrupar por clienta), F5 (Mi día sustituye lo repetido), F13 (cifras editadas sobre la franja) y F15 (barra pegajosa con Listo y estado).
- [x] 2026-12-20: aplicado `prisma/add_dashboard_views.sql` en producción (por orden de la dueña) y subido `main` (`220acd5..dead190`).
- [x] P3 y P2 restantes: F18, F19, F24, F26, F31 y F33 (ver [ftd/inicio-critique-p1](ftd/inicio-critique-p1.md)).
- [x] F28 (Sunny saluda una vez por navegador), F34 (ya cubierto) y F23 (cubierto por «Hoy»), ver la ficha.
- [x] F29 hecho para los diálogos de las vistas (portal + botones al fondo). Pendiente solo si quieres lo mismo en el resto de diálogos de la app. Antes: F29 (diálogos en hoja inferior en móvil; hoy la regla global de `app/globals.css` los pone a pantalla completa y la cápsula inferior tapa su borde, así que cambiarlo es global, no de las vistas).
- [ ] F10 «Copia de la vista actual» es una función nueva y pide decisión: ¿duplicar una vista entra?
- [ ] De esa crítica no queda nada salvo F10; `aprobado` cuenta como pendiente en «Publicaciones de la semana», decide si no debe contar como atrasado.
- [ ] Probar a mano lo que tocó el arreglo de eslint y no se vio en navegador: `PermissionGate` (ya no muestra contenido un instante antes de redirigir), `ChatSettings` con `?ajustes=1`, `useCreateIntent`, paneles de KB y de IA. Sí se vio: `/kb`, `/projects`, `/contacts`, el selector de fecha de Tareas.

