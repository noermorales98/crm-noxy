---
author: Noeli
branch: main
status: done
---
# Inicio: los 4 P1 de la crítica del 2026-12-20

## Intent
Corregir F1–F4 de `.impeccable/critique/2026-12-20T01-01-05Z__app-page-tsx.md` (23/40): «Hoy» come el primer pliegue en las tres vistas (F1), «Contenido» invisible en móvil (F2), «Publicaciones de la semana» sin fecha ni estado (F3) y la vista «Contenido» que casi no es de contenido (F4).

## Scope
- Dentro: F1 (máximo de filas de «Hoy» de 5 a 3), F2 (selector a 390 px), F3 (estado y fecha en el widget), F4 (preset de «Contenido» con los widgets de contenido que ya existen) y el permiso de Contenido en los fetchers que ese preset vuelve visibles por defecto.
- Fuera: los 19 P2 y 9 P3 (F5–F35), el rediseño de «Hoy» y el SQL (no cambia el esquema).
- Decisiones de la dueña al pedir «Los 4 P1»: F4 cambia la tabla de diseños de partida de la spec `inicio-vistas` (línea 100) y F1 cambia el «máximo cinco filas» de la spec `inicio-hoy`; ambas se anotan como revisión.

## Checklist
- [x] F1 · `MAX_ROWS` de `src/lib/today.ts` en 3, con «Ver N más» por destino; prueba: 8 elementos → 3 filas + enlaces.
- [x] F2 · a 390 px las tres vistas caben o hay pista clara de la tercera; «Nueva vista» pasa a botón de icono de 44 px por debajo de 640 px; prueba de contrato + medida en navegador.
- [x] F3 · cada cliente muestra su peor estado (atrasada/pendiente/publicada) en texto, no solo un punto; prueba de la función pura.
- [x] F4 · preset «Contenido» = widgets de contenido existentes; los fetchers de contenido devuelven vacío sin permiso; prueba de comportamiento con `access.content = false`.
- [x] `npm test`, `tsc`, eslint ≤ 581, `npm run build` y comprobación en navegador (390 y 1280).

## Evidence
- Commit `621decf`. `npm test` 1995 pasan / 0 fallan; `tsc` sin errores en código fuente; eslint 581 errores (línea base 621); `npm run build` verde (en worktree aparte).
- F1: con 8 elementos, 3 filas y los «Ver N más» suman 5; con 4, 3 filas y un «Ver 1 más». Navegador: 3 filas en «Hoy» a 390 y a 1280 px.
- F2: a 390 px las tres píldoras se ven enteras (71+77+101 px en 353 de ancho útil, sin desplazamiento); «+» y «⋯» miden 44×44 en una segunda línea; sin desbordamiento horizontal. A 1280 px todo va en una línea y «Nueva vista» conserva el texto. Coste: una línea más de 44 px en móvil (con el «⋯» no caben 397 px en 358).
- F3: en el navegador, las clientas con todo subido dicen «3 publicadas» y Angie Lomeli «1 pendiente · 2 atrasadas» en rojo, coherente con «Hoy». Sin punto de color. «Publicada» = `publishStatus` `subido`; `aprobado` y `editado` cuentan como pendientes.
- F4: la vista «Contenido» muestra Piezas de hoy, Pendientes del mes, Calendarios activos, Publicaciones de la semana, En edición y Próximas piezas. Los cinco fetchers de contenido devuelven vacío sin consultar la base si no hay permiso (prueba con consulta espía). Cierra Q2.
- No verificado: una persona real sin permiso de Contenido en el navegador; el cambio de preset no toca vistas ya guardadas.
- Hallazgo aparte: F35 de la crítica (botón «N» sobre «Inicio» en la barra inferior) es el indicador de desarrollo de Next.js, no un defecto; solo existe en desarrollo.

## Next
Quedan F5–F35 (19 P2 y 9 P3, menos F35 que era falso positivo). Siguiente candidato: F6 (contraste de la píldora seleccionada) y F7/F8 (menú ⋯).

## F6, F7 y F8 (2026-12-20)
- F6: la píldora activa lleva borde y anillo interior con `--nav-active-ink`. Medido en el navegador: anillo 12,47:1 frente al fondo de la página (el borde de las inactivas es 1,31:1); texto sobre la píldora 10,5:1.
- F7: el ⋯ va dentro de la celda de la vista activa, a 2 px de su píldora, y el menú abre con «Vista «Mi día»» como encabezado no interactivo. A 390 px las tres píldoras siguen cabiendo sin desplazamiento (353 de 353) y sin desbordamiento horizontal.
- F8: `ActionMenu` admite `menuClassName` (por defecto `w-52`); el de vistas usa `w-60` y «Restaurar diseño inicial» ya no se corta. Esc cierra y devuelve el foco al ⋯.
- Revisor de contexto fresco (tier 1): encontró un fallo real que introducía F7: con el ⋯ cerca del borde izquierdo el menú (anclado por la derecha) salía de la pantalla (medido: borde izquierdo en −107 px). Arreglado: tras abrir, si el borde queda a menos de 8 px, se ancla a 8 px. Medido después: borde izquierdo en 8 px.
- Controles: 2000 pruebas pasan, `tsc` limpio, eslint 581 errores.
- No verificado: tras reescribir el arreglo sin `setState` (la regla de React lo impedía) no volví a abrir el navegador; las pruebas de contrato sí pasan. Tampoco probé ⋯ con una vista renombrada muy larga ni con 8 vistas.

## F9, F10 (textos) y F11 (2026-12-20)
- F9: los radios del punto de partida medían 44×44 por la regla global `.noxy-product-frame :is(button, input, …)` de `src/styles/crm-framed.css`. Con `min-h-0! min-w-0!` miden 16×16 (medido a 1280 y a 390 px); la tarjeta entera (199×70 en escritorio, 171×70 en móvil) sigue siendo el objetivo táctil. No toqué la regla global, para no cambiar otros radios del producto.
- F10 (parte de textos): cada punto de partida dice qué trae, según los widgets reales de su diseño. Sin desbordamiento a 390 px.
- F10 pendiente, a propósito: «Copia de la vista actual» es una función nueva (duplicar una vista), no un arreglo; pide decisión de spec.
- F11: el error va bajo el campo de nombre, en la fila del contador, en crear y en renombrar. El borde de peligro necesitó `!`: una regla del tema sin capa pisaba la utilidad (medido: borde `rgb(180,35,24)`, el token de peligro).
- Revisor de contexto fresco (tier 1): Approved, sin hallazgos.
- Controles: 2004 pruebas pasan, `tsc` limpio, eslint 581.
- Aviso «1 Issue» del overlay de desarrollo durante la prueba: es el `invalid_request` de Google Calendar en la cuenta local, ajeno a este cambio.

## Modo edición: F12, F14 (flechas), F16, F17 y F30 (2026-12-20)
- F17: entrar en «Personalizar» ya no abre el panel; se abre con «Agregar widgets o pestañas». Navegador: sin diálogo abierto al entrar (1280 y 390 px).
- F30: «Hoy» se oculta mientras se edita. Lo editable empieza en y=244 a 1280 px (antes 588) y en y=359 a 390 px.
- F16: la fila de edición dice «Editando «Mi día»» y, al cambiar a «Ventas» o crear una vista nueva con la edición activa, el modo sigue activo y el rótulo cambia. El «Deshacer», el panel abierto y lo pendiente se limpian o se envían a la vista vieja, como antes (lo confirmó el revisor leyendo `showView`, `flushPendingSave` y `retrySave`).
- F12: la tabla vacía en edición (comprobada con una vista «Vacía» creada en la prueba) dice «Agrega las que necesites.» y ofrece «Agregar pestañas», que abre el panel. El texto «Pulsa Personalizar» era siempre incorrecto: esa rama solo se pinta en edición.
- F14, parcial: flechas ← → con nombres «Mover X antes» y «Mover X después» (la rejilla es horizontal). A 390 px las tres acciones de cada tarjeta miden 44×44 con 19 px entre «después» y «Quitar»; ese hueco no cambió, no es una separación nueva.
- Pruebas previas revisadas por decisión explícita, no debilitadas: `customizer-views-contract` (ya no sale de edición al cambiar de vista) y `mobile-fixes`/`mobile-layers` (nombres «antes/después»). Nuevas: `edit-mode-contract.test.ts` (5).
- Specs: `inicio-vistas.md` (F16, F17) e `inicio-hoy.md` (F30) con entrada en `## Revisions`.
- Revisor de contexto fresco (tier 1): Approved. Detalle menor corregido: un comentario viejo decía «Subir/Bajar».
- Controles: 2009 pruebas pasan, `tsc` limpio, eslint 581.
- Pendiente a propósito: F13 (editar las cifras sobre la StatStrip) y F15 (barra fija con «Listo» y estado) son decisiones de diseño, no arreglos. Al salir de edición «Hoy» se vuelve a montar y repite su animación de entrada (cosmético).

## «Hoy» y puntos de las listas: F21 y F20 (2026-12-20)
- F21: la cabecera de «Hoy» ya no dice «3 elementos» (genérico) sino lo que se ve: «3 atrasadas · 2 más», «1 atrasada · 2 para hoy · 3 más». Lo oculto se llama «más» porque solo se sabe si es atrasado lo de las filas visibles. Navegador: «3 atrasadas · 2 más» a 1280 y 390 px, sin desborde (el texto cabe en 115 px). Sustituye a `todayCountLabel` (F23 anterior); su prueba pasó a `todaySummaryLabel`, no se debilitó.
- F20: `ListRow` admite filas sin punto. Seis listas pierden el punto fijo sin significado (últimos contactos, campañas, proyectos, actividad reciente, eventos de Google, cotizaciones abiertas). Se conservan los que dicen algo: estado de la pieza, color del tipo de cita, pagado o no, y las listas de un solo estado (pendientes, vencidos, perdidos). `widget-dots-contract.test.ts` (3).
- Controles: 2012 pruebas pasan, `tsc` limpio, eslint 581, `rsc risk` tier 1.
- F22 (3 filas de la misma clienta) **no se tocó**: agrupar cambia el modelo de «Hoy» y qué cuenta como una fila. En los datos reales de la prueba las tres filas son piezas distintas de Angie Lomeli, atrasadas 7, 4 y 3 días. Queda como decisión de la dueña.
- Hallazgo ajeno: hay una segunda `<section aria-labelledby="today-heading">` dentro de un `div` con `hidden` (display none, 0 de alto), ya existente. No afecta a lo visible; sí duplica el `id` en el DOM.

## F22, F5, F13 y F15 (2026-12-20)
Las cuatro decisiones son de la dueña: «agrúpalo por clienta», «sustitúyelo» (F5), «continúa con F13 y F15».
- F22: `buildToday` agrupa las piezas de contenido por clienta (`content:client:<id>`, `count`, atraso mayor, enlace a `/contenido/<clienta>`, acción «Abrir clienta», sin «Marcar hecho»). «Ver N más» y la cabecera cuentan piezas. Navegador con datos reales: «Angie Lomeli · 3 piezas · atrasada 7 d», cabecera «3 atrasadas · 2 para hoy», y entran la cita y la tarea que antes quedaban fuera del tope de tres. 5 pruebas nuevas en `today.test.ts`.
- F5: «Mi día» = Tareas pendientes, Citas próximas, Seguimientos vencidos, Pagos por cobrar y Actividad reciente. Navegador: una vista nueva desde «Mi día» muestra esas 4 cifras y «Actividad reciente», sin la agenda de Google ni la lista de seguimientos. El texto de ayuda del diálogo pasa a «Tareas, citas, seguimientos y cobros».
- F13: `StatCell`, `statGridClass` y `statSpanClass` salen de `StatStrip` y la edición los usa: las cifras se editan en la misma rejilla (3 columnas a 1280 px, 2 a 390 px) con los controles dentro de cada celda. Los controles (asa, ← →, ×) son un solo componente (`EditControls`) para cifras y widgets. Reordenar con ← → en una cifra funcionó en los dos sentidos.
- F15: barra pegajosa arriba con «Agregar», «Editando «X»», «Listo» y el estado de guardado. Al bajar 700 px pasó de y=180 a y=32 y quedó por encima de las tarjetas. A 390 px cabe en una fila de 62 px sin desborde (el nombre de la vista se recorta con puntos suspensivos). Se eligió pegajosa y no `fixed` (decisión de #7: no competir con la burbuja ni con la barra inferior). El encabezado ya no repite «Listo»; el foco pasa a «Listo» al entrar y vuelve a «Personalizar» al salir (comprobado).
- Pruebas revisadas por decisión explícita, no debilitadas: `mobile-layers-contract` #8 (el botón del encabezado ya no alterna «Listo»), `stat-strip-contract` y `ui-contract` (el marcado de la franja ahora vive en `StatCell`; misma intención).
- Controles: 2024 pruebas pasan, `tsc` limpio, eslint 581, `rsc risk` tier 1.

## P3 y P2 restantes: F18, F19, F24, F26, F31 y F33 (2026-12-20)
- F18: «Inicio» para la página, «widget» para sus piezas, «cifra» para los números. Fuera «dashboard» (vacío de la rejilla, panel «Agregar a Inicio», aria-label de la tabla) y «(KPI)» (ahora «(cifra)»).
- F19: pestañas de la tabla en mayúscula de frase («Próximas citas», «Tareas pendientes», «Deals recientes», «Pagos recientes», «Proyectos recientes»).
- F24: `widgetSpans` reparte columnas fila a fila y estira la tarjeta que precede a un hueco; lectura y edición usan `widgetSpanClass`. Navegador a 1280 px: Mi día, Ventas y Contenido con todas las filas llenas.
- F26: `failedKeys` sube a estado; un widget, una cifra o una pestaña cuya lectura falló dice «No se pudo cargar» (la cifra queda en «—», no en un 0 inventado). `widgetLoadFailed` no cuenta como fallo un dato que sí llegó. Navegador, simulando un 500 en `dashboard-data`: Ventas 7 avisos y Mi día 8, con el banner global.
- F31: «Borrar la vista» nombra los widgets que se pierden (4 y «N más»), las pestañas y cómo recuperarla (punto de partida o volver a agregarlos). Probado: «Se borra con 9 widgets (… y 5 más) … punto de partida «Mi día».»
- F33: «[» y «]» pasan a la vista anterior/siguiente con vuelta en los extremos; no actúan dentro de campos, con atajos del sistema ni con un diálogo abierto; `title` y `aria-keyshortcuts` lo dicen. Navegador: Contenido → Mi día → Contenido.
- **F29 no se hizo.** La regla global de `app/globals.css` (popups ≤1023 px a pantalla completa) ya existe y, con la capa bajo la cabecera, la cápsula inferior tapa el borde: pegar los botones al fondo los dejaba ocultos (lo probé y lo revertí). Pide una decisión global (sacar los diálogos a un portal).
- Pruebas: la de «borrar y restaurar piden confirmación» ahora mira el texto en `deleteViewMessage`. 2048 pruebas pasan, eslint 581, `tsc` solo falla en `.next` generado, `rsc risk` tier 1.
- Revisor de contexto fresco: 1 defecto medio corregido (F33 no funcionaba con AltGr/Option de teclados españoles; ahora solo se descarta Cmd y Ctrl sin AltGr) y 1 bajo (se ignora la repetición de tecla). Quedan anotados, sin cambio: al volver a una vista con fallo hay un instante sin aviso hasta que termina la lectura (ya era así), y el atajo solo se anuncia con `title`.

## F28, F34 y F23 (2026-12-20)
- F28: el «¡Hola!» de Sunny se recuerda en `localStorage` (antes `sessionStorage`): sale una sola vez por agente y navegador, no en cada sesión. `hello-once-contract.test.ts` (2; la primera falló en rojo antes del cambio). Sin almacenamiento disponible no saluda. Limitación: es por navegador, no por cuenta.
- F34: ya cubierto en código, las filas de «Publicaciones de la semana» llevan `min-h-11` (cambio de los P1). No lo medí de nuevo en el navegador a 390 px.
- F23: cubierto por decisiones anteriores, el titular es solo el saludo y la fecha, y el resumen vive en la cabecera de «Hoy» (F21). Se cierra sin cambios.
- Siguen abiertos: F29 (global) y F10 (función nueva).

## F29 (2026-12-20)
- Los diálogos de las vistas (nueva, renombrar, restaurar, borrar) salen a un portal en `document.body`: así dejan de quedar bajo la cabecera y la cápsula inferior no tapa su borde. En móvil sus botones van pegados al fondo (`max-sm:mt-auto`, con 16 px de aire).
- Navegador a 390 px: diálogo de 0 a 800 px, «Cancelar» y «Crear vista» en 756–800 y pulsables (`elementFromPoint` da el botón).
- Revisor de contexto fresco: Approved. Su observación (falta altura en móvil) no aplica: la regla global de `app/globals.css` fija `height: 100%` bajo 1024 px.
- Alcance: solo estos cuatro diálogos. El resto de diálogos de la app conservan el problema de la capa bajo la cápsula; arreglarlos es el mismo cambio (portal) en cada uno.
- Controles: 2051 pruebas pasan, eslint 581, `rsc risk` tier 1.

## Error de producción «timeZone is not defined» (2026-12-20)
- Síntoma: solo en el Inicio, pantalla «Algo salió mal». No salía en desarrollo.
- Causa: el minificador de Next (build de producción) inlinó `dayKey` dentro de `greetingFor` y dejó `{timeZone, …}` (propiedad abreviada) sin renombrar el parámetro, así que quedaba un `timeZone` sin declarar. Encontrado en el chunk compilado del saludo.
- Arreglo: `src/lib/dashboard-greeting.ts` usa `timeZone: zone` explícito y sin abreviar. Prueba `dashboard-greeting-minify-contract.test.ts` (roja antes del cambio).
- Evidencia: `next build` antes del arreglo: chunk con `{timeZone,year:…}` suelto; después: 0 apariciones abreviadas en todos los chunks de cliente. No pude abrir la app de producción local (fallo de configuración de auth del worktree), así que la confirmación final es el build, no la pantalla.
- Sin revisor de contexto fresco: es un renombrado de variables sin cambio de lógica, cubierto por las 11 pruebas del saludo y por el build.

## F10: «Copia de la vista actual» (2026-12-20)
Decidido por la dueña con las tres recomendaciones: solo en el diálogo de «Nueva vista» (sin «Duplicar» en el menú ⋯), nombre propuesto «Copia de X» y se copian widgets y pestañas.
- Servidor: `createBodySchema` admite `copyOf` (id opcional, 1–100); `createView` copia `widgets` y `tabs` de esa vista en arrays propios. Acepta ids de partida aún sin guardar (`preset:…`). Orden de errores: límite, nombre, no encontrado. Sin migración: usa la misma tabla.
- Cliente: `buildCreatePayload` lleva `copyOf` solo si se pide copia; `copyName` acorta a 30 caracteres. El diálogo recibe la vista activa, añade la quinta opción y escribe «Copia de X» solo si la persona no tecleó su propio nombre.
- Pruebas: 4 de servicio, 1 de esquema, 2 de payload y 3 de cableado (`view-copy-contract.test.ts`); todas rojas antes. `view-switcher-contract` cambió la forma de comprobar el cuerpo (misma intención).
- Navegador (1280 px): opción «Copia de la vista actual — Los mismos widgets y pestañas de «Mi día»», nombre propuesto «Copia de Mi día», se crea y se abre; sus 10 títulos de widgets coinciden con los del original.
- Controles: 2063 pruebas pasan, eslint 581, `rsc risk` tier 1.
- Nota local (no es un fallo del código): «Cannot read properties of undefined (reading 'findMany')» en `dashboard-views-store.ts` sale cuando el servidor de desarrollo sigue con un cliente de Prisma anterior; el cliente en disco ya tiene `dashboardView`. Se arregla reiniciando `npm run dev` (tras `npx prisma generate`).
- Revisor de contexto fresco: autorización y validación limpias (`copyOf` ajeno da `not-found`; la ruta toma usuario y organización de la sesión). Dos hallazgos corregidos: (1) copiar con un guardado fallido pendiente copiaba el diseño viejo, ahora da el error «Los últimos cambios de esta vista no se guardaron…» sin cerrar el diálogo; (2) «Copia de X» se quedaba al cambiar de opción, ahora se retira. Sin corregir: rama defensiva sin `active` (no ocurre hoy).

## Selector de vistas simplificado (2026-12-20)
Petición de la dueña tras verlo: «ese borde negro feo», «no estás llevando el UI correcto», «no pongas el menú de 3 puntos al lado de la seleccionada; unifícalo en Personalizar».
- La vista elegida pierde el anillo y el borde oscuro (F6): ahora `border-transparent bg-nav-active font-semibold` (se distingue por relleno y peso, como el resto de la navegación). Las pruebas F6 y F7 se revisaron a propósito: contradecían esta decisión.
- El menú ⋯ (Renombrar, Restaurar diseño inicial, Borrar) ya no está junto a la pestaña: vive en `ViewActionsMenu.tsx`, dentro de la barra pegajosa de edición («Agregar | Editando «X» | ⋯ | Listo»). Fuera de «Personalizar» no hay acciones de vista; «Nueva vista» sigue visible.
- Los diálogos de renombrar, restaurar y borrar se movieron tal cual (portal, botones al fondo en móvil, aviso de qué se pierde). El selector queda con solo píldoras, «Nueva vista» y los atajos `[` `]`.
- En móvil la barra muestra «Agregar | «Mi día» | ⋯ | Listo» (sin la palabra «Editando») para que el nombre se lea; el texto completo se conserva a partir de `sm`.
- Navegador: 1280 px sin borde ni ⋯ fuera de edición; en edición el menú está en la barra y abre sus tres acciones; el aviso de borrar sale completo; el foco vuelve al ⋯; al pulsar «Listo» el menú desaparece. 390 px: una fila de 62 px, ⋯ de 44×44, sin desborde.
- Pruebas: `view-actions-contract.test.ts` (3, rojas antes). 2068 pasan, eslint 581, `rsc risk` tier 1.
- Revisor de contexto fresco: Approved. Notas sin bloqueo: renombrar y borrar ya solo se hacen editando (decisión de producto), y la prueba nueva localiza la barra con una ventana fija de caracteres.

## «Nueva vista» unificada en «Personalizar» (2026-12-20)
Petición de la dueña: «igual esta sección de nueva vista, unifícalo en personalizar».
- El botón «Nueva vista» sale del selector, que queda solo con las píldoras (y desaparece la segunda línea con el «+» que ocupaba el móvil). Es la primera acción del menú ⋯ de la barra de edición: «Nueva vista · Renombrar · Restaurar diseño inicial · Borrar».
- El diálogo de crear (con «Copia de la vista actual», F10) se monta en `ViewActionsMenu` y recibe la vista que se edita; `handleCreateView` se pasa ahora a `ViewActionsMenu`, no al selector.
- En móvil la barra pierde el texto «Editando «X»» (la píldora elegida ya se ve resaltada encima): «Agregar · ⋯ · Listo» en una fila de 62 px, sin desborde. Desde `sm` el texto sigue.
- Navegador (1280 y 390 px): el menú lista las 4 acciones; crear «Copia de Mi día» abre la copia y sigue en edición; borrar la copia vuelve a las 3 vistas. Pruebas: 2070 pasan, eslint 581, `rsc risk` tier 1.
- Revisor de contexto fresco: Approved. Aplicada su nota menor: en móvil «Editando «X»» pasa a `sr-only` (no ocupa sitio pero los lectores de pantalla lo siguen leyendo).
