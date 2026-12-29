# SDD decisions (append-only)

## 2026-11-05 — Rediseño del CRM privado: lenguaje B «Obsidiana estructural»

- Opciones: A (aplicar el DESIGN.md actual), B (lenguaje nuevo), no hacer nada. Elegida **B** por el dueño: el lenguaje actual se ve genérico, poco moderno y con jerarquía débil.
- Objeción registrada (no bloqueante): el problema medido dominante es el incumplimiento (278 textos < 12 px, 389 colores fuera de tokens). Mitigación exigida en el spec: el lenguaje vive en tokens y piezas comunes.
- Lenguaje: «Obsidiana estructural» frente a «Precisión monocroma» y «Color de marca expresivo».
- Se mantienen paleta Noxy, Open Sauce Two y los 10 temas personales. Sin modo oscuro en este ciclo.
- Movimiento «Expresivo»: enmienda la regla de DESIGN.md contra secuencias de entrada; /form sigue sin movimiento.
- Spec: `specs/rediseno-obsidiana-estructural.md`.

## 2026-11-05 — Plan del rediseño: tokens de marco y movimiento con CSS

- Marco oscuro con 6 tokens nuevos (`frame*`) por tema, en vez de oscurecer `surface-sidebar` (339 usos como panel Lavanda dentro del contenido). Mantiene intacto el resto y deja preparado el modo oscuro.
- Movimiento solo con CSS (keyframes y transiciones con tokens), sin dependencia nueva. El arrastre sigue con `@hello-pangea/dnd`.
- Deuda aceptada: Lucide sale solo de los archivos tocados; la dependencia sigue por pantallas fuera de alcance.

## 2026-11-05 — Revisión: marco claro

- El dueño pide sidebar clara («lo único que quiero que cambies es el color del sidebar, que sea claro») y elige «Ajuste: marco claro»: se mantiene todo el rediseño, sidebar y barra superior en el tono de sidebar de cada tema.
- Consecuencias: el activo pasa de Lima a Índigo (Lima sobre Lavanda = 1.02:1); se anulan «marco oscuro tintado por tema» y los 6 tokens `frame*` del plan; el marco reutiliza el contrato de 14 tokens existente.
- El slug `rediseno-obsidiana-estructural` se conserva para no romper enlaces; los títulos pasan a «marco claro».

## 2026-11-05 — Plan aprobado, aislamiento y skill

- Plan aprobado por el dueño («Apruebo el plan»).
- Aislamiento: carpeta principal, directo en `main` (opciones: carpeta principal / worktree sin rama). Por qué: constitution P15; la otra sesión detectada es la que lanzó este trabajo.
- taste-skill: se commitea solo `skills-lock.json`; la carpeta `.claude/skills/design-taste-frontend` (37 MB) va a `.gitignore` (opciones: solo lockfile / ambos / ninguno).

## 2026-11-05 — Enmienda de navegación (analyze F1)

- Opciones: mantener la navegación actual con estilo nuevo / adoptar la de la maqueta. Elegida **adoptar la maqueta**.
- Sidebar plana con los 17 destinos actuales en 4 grupos (Principal, Ventas, Calendario, Espacios); submenú contextual con «Volver» en Correo, Docs, Contenido y Asistente; barra móvil Inicio · Contactos · Pipeline · Tareas · Más; solo contadores existentes.
- Analyze re-run: PASS (2 LOW aceptados).

## 2026-11-05 — Tinta del destino activo  (feature: rediseno-obsidiana-estructural, task: T001)
Context   — En el marco claro, el activo usa texto/icono/barra de color. `actionPrimary` no llega a 4.5:1 sobre blanco en noxy-memory (2.75) ni noxy-lime (1.19): son rellenos que llevan Obsidiana encima (regla de pares).
Options    — (a) cambiar los colores de acción de esos temas; (b) pastilla rellena con acción + su foreground; (c) tinta derivada: acción si ≥ 4.5:1, si no Obsidiana.
Decision   — (c) `navActiveInk(theme)`.
Why        — No altera la identidad de ningún tema ni la maqueta aprobada en los 8 temas que cumplen, y respeta la regla de pares de DESIGN.md. Revisable por el dueño (review-after).

## 2026-11-05 — Sin config SDD  (feature: rediseno-obsidiana-estructural, task: T001)
Context   — `02-DOCS/wiki/sdd/config.yaml` no existe; implement recomienda `sdd-init`.
Decision   — Usar los comandos de la constitution como fallback y no bloquear; recomendar `sdd-init` como mejora posterior.

## 2026-11-05 — Tests de superficie con valores superados  (feature: rediseno-obsidiana-estructural, task: T002)
Context   — `src/lib/crm-surface-style.test.ts` (2026-08-18) fijaba `--radius-surface: 20px`, `--radius-control: 12px` y la sombra de menú `0 10px 28px …`. Contradice el §0 del plan aprobado (control 10 px, superficie 12 px, solo overlay `0 8px 8px`) y el `DESIGN.md` previo (10/12). `analyze` no lo detectó.
Options    — (a) mantener los valores viejos y no cumplir el plan; (b) actualizar los valores esperados al contrato aprobado con la misma exigencia; (c) borrar los tests.
Decision   — (b). Se conserva la aserción exacta (equal), solo cambian los valores y el nombre del test.
Why        — Es la misma regla con la decisión nueva; (c) sería debilitar la red de tests.

## 2026-11-05 — Cliente de Prisma regenerado y nueva línea base de tsc  (feature: rediseno-obsidiana-estructural, entre T002 y T003)
Context   — El dashboard y `/api/contacts` fallaban en local con `Unknown argument hideContacts`: el cliente generado en `node_modules/.prisma` era del 5 de octubre y el esquema añadió el campo después.
Decision   — `npx prisma generate` (aprobado por el dueño: «Sí, ambas cosas»). Solo regenera código local; no toca la base de datos ni archivos versionados.
Effect     — tsc baja de 66 a 19 errores (los 47 restantes eran tipos de Prisma desactualizados). Para el trinquete de este trabajo se usa **19** como línea base efectiva: ninguna tarea puede subirla. La constitution (≤ 66) sigue cumpliéndose; actualizar su cifra es decisión del dueño (enmienda).

## 2026-11-05 — Cierre de T003 tras la ronda 3  (feature: rediseno-obsidiana-estructural, task: T003)
Context   — La ronda 3 (máximo del ledger) dejó 1 should-fix y 3 nits, todos de precisión en las regex del propio test de contrato (StatStrip tone/flag, extractor de clases con template literals, límites del clamp).
Options    — (a) aparcar T003 en la cola de decisiones (bloquea T004); (b) corregir y registrar como trivial sin peso de negocio (implement, paso g).
Decision   — (b). Corregidos y validados con fixtures de scratch: formas correctas pasan (`cn(… dragging && overlay)`, desestructuración, claves entre comillas, `Math.min(5, Math.max(0, i))`) y formas incorrectas fallan (`hover:transition-colors` y `transition-[transform]` junto a `crm-lift`, transición en `${cond ? … : "transition-colors"}`, límite 3).
Why        — Sin cambio de alcance ni de contrato de producto; el riesgo residual es de falso rojo en T004, que se detectaría y corregiría al implementar.

## 2026-11-05 — Modelo de navegación y dos consecuencias  (feature: rediseno-obsidiana-estructural, task: T005)
Context   — La revisión de T005 mostró que comprobar la navegación con regex sobre el JSX era frágil (falsos rojos y verdes) y dejaba sin probar «Volver», el contador de correo y el teclado del panel.
Decision   — Modelo puro `src/lib/crm-navigation.ts` probado ejecutándolo; el contrato del shell solo mira JSX/CSS con un analizador de etiquetas.
Consecuencia 1 — **Bóveda contextual** (5.ª sección): `VaultNav` es el único selector de clientes; el spec decía «ninguna función de esos submenús se pierde». Desviación del texto del spec (que listaba 4), registrada para revisión del dueño (review-after).
Consecuencia 2 — **Se retira «Editar barra»** de la barra móvil (personalización por usuario en `localStorage`): el dueño eligió «cuatro destinos fijos y Más». Las preferencias guardadas quedan sin uso.
Interfaz nueva — `--nav-active-ink` en `crmThemeCssVariables` y `:root`.

## 2026-11-05 — Cierre de T005 tras la ronda 3 (pass)  (feature: rediseno-obsidiana-estructural, task: T005)
Context   — Ronda 3 en pass con 1 pregunta y 3 nits.
Decision   — (1) **UX de «Volver»**: elegir cualquier destino de la lista plana anula el descarte, así que pulsar «Correo» estando en /emails reabre su submenú (contrato: `setX(null)`). (2) Los iconos de navegación heredan `currentColor` (sin `ICON_COLOR` ni `color` fijo), para que la tinta activa llegue al icono. (3) Las clases de la barra móvil se buscan en el `<nav>` o su primer hijo, no en una ventana de 400 caracteres. (4) El setter de «Volver» acepta cualquier nombre de variable que venga de `usePathname()`.
Why        — Ajustes de precisión del contrato sin cambio de alcance; registrados en lugar de una 4.ª ronda.

## 2026-11-06 — Token `line` frente a las reglas heredadas de bordes  (feature: rediseno-obsidiana-estructural, task: T008)
Context   — `globals.css` tiene tres reglas antiguas bajo `[data-crm-theme]` que, para todo elemento con `border-border-subtle`, ponen el borde transparente, el fondo de enlaces/botones en Lavanda y fuerzan el radio de superficie (diseño previo «sin bordes»). Anulaban los bordes de la maqueta aprobada (bloques, hoja, KPI).
Options    — (a) borrar las reglas (cambia de golpe el aspecto de pantallas fuera de alcance); (b) token nuevo `line` (`@theme inline`, mismo color que `border-subtle` y sigue al tema) usado por el lenguaje nuevo; las reglas siguen aplicando solo al código heredado.
Decision   — (b). Piezas, shell y pantallas del alcance usan `border-line` / `divide-line`; los contratos lo exigen.
Why        — Respeta el alcance (pantallas fuera de alcance sin cambios) y deja retirar las reglas heredadas en otro ciclo.

## 2026-11-06 — Citas: recarga fallida conserva la lista; enlaces mailto/tel  (feature: rediseno-obsidiana-estructural, task: T013)
Context   — La revisión de T013 vio que una recarga fallida tras Completar/Cancelar/Eliminar sustituía la lista por ErrorState, que `updateStatus` no trataba errores y que el email y teléfono del invitado pasaron a ser enlaces.
Options    — (a) dejar el comportamiento; (b) ErrorState solo sin datos y toast en recargas; (c) revertir los enlaces.
Decision   — (b). `fetchAppointments({ refresh: true })` tras una acción: si falla, la lista se queda y sale un toast. `updateStatus` comprueba `res.ok` y avisa con un toast. El esqueleto y «Cargando citas…» solo salen en la primera carga. Los enlaces mailto/tel se mantienen.
Why        — El spec pide estados de error visibles sin perder datos ya cargados. Los enlaces siguen el mismo patrón que contactos y empresas (filas móviles con `tel:`), así que son coherencia del rediseño, no una función nueva. El Segmented de 4 opciones con scroll horizontal a 375 px es el comportamiento común de la pieza; se revisa en T014.

## 2026-11-06 — Proyectos: lista en DataList, borrado visible y onDeleted  (feature: rediseno-obsidiana-estructural, task: T011)
Context   — La rejilla de tarjetas de proyectos tenía el borrado oculto hasta hover y `router.refresh()` no quitaba la fila de una lista pedida en el cliente. La cabecera del espacio usaba iconos de Lucide en el panel de compartir y un disparador de 32×24.
Options    — (a) conservar la rejilla; (b) DataList con borrado siempre visible.
Decision   — (b). `DeleteProjectButton` recibe `onDeleted` y la lista quita la fila. Se añade estado de error con reintentar. `ProjectSharePanel` pasa a Hugeicons y su disparador mide 44 px. `ProjectHeaderSetter` marca `pageHeader: true`. El resumen del proyecto (`app/projects/[id]/page.tsx`) queda fuera de T011 y conserva texto pequeño.
Why        — Con el borrado visible, la fila que no desaparecía parecería un fallo. El aviso de lint `set-state-in-effect` del montaje se acepta: el archivo queda en 1 error frente a 3 de la línea base.

## 2026-11-06 — Pipeline: tablero común, filas de clientes, historial en DataTable  (feature: rediseno-obsidiana-estructural, task: T009)
Context   — El tablero, los clientes recurrentes y el historial tenían texto de 9 a 11 px, etiquetas en mayúsculas con tracking, acciones solo con hover, emojis como estado y el botón principal en la barra superior.
Options    — (a) restilar sin cambiar estructura; (b) componer con Board/BoardColumn/BoardCard, DataList y DataTable.
Decision   — (b). `BoardColumn` gana dos props opcionales: `accent` (color de etapa guardado por el usuario) y `footer` («Agregar deal» fuera de la zona de soltar). `Board` lleva `scroll-px` para que el snap respete el margen a 375 px. Las tarjetas de clientes pasan a filas con «Marcar pagado» y borrar siempre visibles. 🎉/❌ pasan a chips «Ganado»/«Perdido». «Necesita atención» usa Lima (urgente). El historial usa `backHref` de la barra superior en vez de su flecha propia. Se añaden estados de error con reintentar. Intro abre el deal salvo durante un arrastre con teclado. `DataTable` reordena sus clases para que el contrato de UI vuelva a casar (`hidden lg:block`).
Why        — DESIGN.md manda conservar los colores de datos (fuentes, etapas, avatares) y reservar Lima para lo urgente. La pieza común evita tres variantes de tablero y de tabla.

## 2026-11-06 — Navegación por áreas y tests de navegación sustituidos  (feature: rediseno-obsidiana-estructural, task: T015)
Context   — La ronda 2 aprobada cambia el primer nivel de la sidebar: de 17 destinos en 4 grupos a 11 entradas en 3 grupos, con áreas que abren submenú.
Options    — (a) mantener `NAV_GROUPS` plano y añadir agrupación solo en la vista; (b) modelar las áreas en `crm-navigation.ts` (`NavArea`, `AREA_ITEMS`, `NAV_DESTINATIONS`).
Decision   — (b). Los tests de `crm-navigation.test.ts` que fijaban la estructura de la ronda 1 se **sustituyen** (no se debilitan): se conservan las garantías (17 destinos, permisos, contador de correo, «/» exacto, «Volver», barra móvil) y se añaden las de áreas. El chevrón › y el texto «, abre submenú» para lector de pantalla van en áreas y en Correo, Docs, Bóveda y Contenido; no en Asistente (chrome propio). Un área sin destinos visibles no abre un panel vacío. La marca es el isotipo oficial a 20×15 px con `alt=""` junto a «Noxy».
Why        — El modelo puro se prueba ejecutándolo y la sidebar solo lo pinta; así el resaltado y los permisos no dependen de React.

## 2026-11-06 — Piezas compartidas a 44 px y `selectInline`  (feature: rediseno-obsidiana-estructural, tasks: T018)
Context   — Las pantallas de la ronda 2 repetían botones `btnPrimary`/`btnGhost` (40 px) y el disparador de `DatePicker` (40 px), y `${inputCls} w-auto` no ganaba a `w-full`.
Options    — (a) corregir cada pantalla; (b) corregir la pieza compartida.
Decision   — (b). `btnPrimary`/`btnGhost` pasan a `min-h-11 lg:min-h-10` (también llega a `/login`, que solo crece en móvil); el `DatePicker` normal pasa a `min-h-11 lg:min-h-10` con anillo `focus` (la variante `compact` no cambia de alto); `selectInline` = `input` con `w-auto`. La fila de escritorio de cotizaciones enlaza desde el folio (antes `onClick` en la fila, no accesible por teclado); la fila móvil entera es enlace.
Why        — Un solo cambio arregla todas las pantallas que usan la pieza y no altera superficies públicas más allá de la altura táctil.

## 2026-11-06 — Regla de acción principal en pantallas «pass»  (feature: rediseno-obsidiana-estructural, tasks: T020, T023)
Context   — El contrato común prohibía `addButton` en los archivos «pass» sin PageHeader, pero el calendario de contenido tiene su acción principal («Agregar pieza») en la barra superior, junto a la navegación de mes.
Options    — (a) mover esa acción a un PageHeader que el editor no tiene; (b) limitar la regla «la acción vive en PageHeader» a las páginas que tienen PageHeader.
Decision   — (b). En una pantalla «pass» sin PageHeader no se exige `pageHeader: true` ni se prohíbe `addButton`: la barra superior conserva su h1 y su acción. Los editores y calendarios son chrome de trabajo, no páginas de lista.
Why        — La regla original (plan §3) liga la acción primaria a PageHeader; extenderla a pantallas sin PageHeader no estaba en la spec y obligaba a rediseñar el calendario.

## 2026-11-06 — Prueba del compositor de correo sustituida  (feature: rediseno-obsidiana-estructural, task: T020)
Context   — `crm-surface-style.test.ts` exigía en el compositor de `/emails` un fondo `bg-brand-obsidian/55` con `backdrop-blur-[2px]` y un panel `bg-white`. La ronda 1 del rediseño aprobó «sin cristal» y superficies por token.
Options    — (a) conservar el blur para que pase la prueba; (b) sustituir la prueba por el contrato aprobado.
Decision   — (b). La prueba exige ahora fondo sólido `bg-brand-obsidian/45`, ausencia de `backdrop-blur` junto al compositor y panel `bg-surface-elevated rounded-surface overflow-hidden`. No se debilita: cambia lo que protege porque cambió la regla.
Why        — La spec prohíbe el cristal en el shell y sus pantallas; mantener la prueba antigua obligaría a incumplir la spec aprobada.

## 2026-11-07 — Sin barra superior: los controles pasan a PageHeader y a una fila de la hoja  (feature: rediseno-obsidiana-estructural, tasks: T028, T030)
Context   — Ronda 3: la persona pidió quitar el navbar superior. Orden, filtros, botón principal, acciones y «volver» salían de `Header.tsx` leyendo `HeaderContext`; 30 pantallas dependen de esa configuración.
Options    — (a) reescribir cada pantalla para pintar sus propios controles; (b) extraer los controles a `PageControls` y pintarlos desde `PageHeader` (pantallas de lista), más una fila `PageBar` dentro de la hoja para las pantallas sin PageHeader (editores, calendarios, detalle).
Decision   — (b). `Header.tsx` se elimina; `useOptionalHeader` evita lanzar fuera del proveedor. `PageBar` no es una barra global: ocupa la parte alta del contenido, cede el paso a PageHeader (`pageHeader: true`) y conserva el único h1. Búsqueda (⌘K) y campana pasan a la cabecera de la sidebar; en móvil se alcanzan dentro del cajón («Más»).
Why        — Mantiene sin tocar la API de `HeaderContext` y las 30 pantallas; ninguna pierde orden, filtros, volver ni botón principal. Costo conocido: Correo y los calendarios conservan una fila fina de título sobre su contenido.

## 2026-11-07 — Pruebas de contrato de la sidebar sustituidas por las del modelo de modos  (feature: rediseno-obsidiana-estructural, tasks: T028, T029)
Context   — `redesign-shell-contract.test.ts`, `assistant-sidebar-navigation-contract.test.ts` y `crm-navigation.test.ts` modelaban el árbol con ramas (`data-tree-parent`, `inert`, `SIDEBAR_OPEN_STORAGE_KEY`, `branchForPath`, `sidebarView`…), que la ronda 3 aprobada retira.
Options    — (a) conservar el árbol para no tocar las pruebas; (b) sustituirlas por el contrato aprobado y podar el código muerto.
Decision   — (b). Las pruebas nuevas exigen tablist de 3 modos, lista plana, búsqueda y campana en la cabecera, segunda columna con estado guardado y ausencia de ramas; las del asistente leen `context-navs.tsx`. Se podaron `sidebarView`, `branchFor*`, `parseOpenBranches`, `initialOpenBranches`, `toggleBranch`, `SIDEBAR_OPEN_STORAGE_KEY` y `NAV_PARENT_ACTIVE`. No se debilita ninguna aserción vigente: cambia lo que protege porque cambió la regla.
Why        — Mantener las pruebas antiguas obligaría a incumplir la spec de la ronda 3.

## 2026-11-08 — Radios más redondos, hoja recta y submenú bajo su elemento  (feature: rediseno-obsidiana-estructural, ronda 3)
Context   — El dueño pidió uniformidad (sidebar con los mismos bordes que el CRM), elementos y tarjetas más redondeados, la esquina de la hoja recta, tablas rediseñadas y que la lista de Correo/Docs/Bóveda/Contenido aparezca debajo de su elemento.
Options    — (a) mantener el tope de 16px de DESIGN.md; (b) subir los tokens y actualizar el contrato.
Decision   — (b). control 14px, superficie 20px, ningún radio sobre 24px (DESIGN.md y las pruebas de tokens actualizadas); `lg:rounded-tl-surface` fuera de la hoja; fila activa, modo activo y cuenta del sidebar con `border-line`; `DataTable` con encabezado tintado fijo, hover por fila y primera columna en peso medio.
Why        — Orden explícita del dueño; el cambio vive en tokens, así todas las superficies quedan uniformes.

## 2026-11-17 — granola-citas
- Spec `granola-citas` aprobada en autopiloto. Dos vías de conexión: clave API (REST) y MCP (OAuth con registro dinámico), sobre un mismo motor de sincronización.
- Pasos de reunión: se extraen del resumen (ninguna vía ofrece un campo de acciones).
- Token y claves cifrados con `secret-box` (AES-256-GCM), como Notion.
- Notas manuales (markdown) e importación de una página de Notion por enlace comparten el modelo de sesión (`GranolaNote`, campo `source`: GRANOLA | MANUAL | NOTION) para reutilizar vínculo, pasos y tareas. El nombre del modelo se conserva por no renombrar código ya escrito.
- Tras el panel tier 2: la ventana de sincronización solo avanza si se cubrió todo; bloqueo por organización; notas privadas, sesiones sin asignar e importación de Notion limitadas a dueño/administradores (decisión de privacidad: el token de Notion y la cuenta de Granola son de toda la organización).
- Ampliación 2: página `/appointments/:id`, markdown con `KbMarkdown` y sugerencias de IA (TASK, APPOINTMENT, CONTACT, SUGGESTION). La IA solo propone; cada sugerencia se crea al aceptarla, una vez, y las descartadas no reaparecen (huella por tipo y título). Las notas privadas de Granola nunca van a la IA.
- Tras el panel de la ampliación 2: generar exige el permiso del asistente; la IA recibe lo ya decidido; datos de terceros delimitados en el prompt; una cita sugerida vencida no se agenda.
- 2026-11-17 — IA: se añade NVIDIA como proveedor (interfaz compatible con OpenAI, clave `NVIDIA_API_KEY`). Sus modelos llevan el prefijo `nvidia:` en el id; los personalizados de Ajustes pueden usarlo. Las sugerencias dejan elegir modelo (endpoint `/api/ai/models`) y ante fallo del proveedor se ofrece cambiar y reintentar. En OpenRouter se salta a la segunda cuenta ante 401/402/403/408/429/5xx, no solo 429.
- 2026-11-17 — La clave de NVIDIA se guarda cifrada en la base por organización (`AiProviderKey`, SQL `prisma/sql/ai-provider-key.{up,down}.sql`), se gestiona en Ajustes › Modelos de IA (solo dueño/administradores) y tiene prioridad sobre `NVIDIA_API_KEY` del servidor. Sin la tabla (código desplegado antes de la migración) la IA sigue funcionando con la variable de entorno. Revisión de seguridad: sin bloqueantes; pendiente (no corregido) validar el modelo del chat contra los disponibles de la organización.
- 2026-11-17 — Sugerencias de IA automáticas por evento (nota nueva/editada/importada/sincronizada), con `after()` para no hacer esperar la respuesta; sin estado nuevo en la base. Respaldo ante fallo: modelos LIGEROS de NVIDIA (`LIGHT_NVIDIA_MODELS`: Nemotron 3.5 Lightning 30B y Bolt 4B, probados), solo si hay clave de NVIDIA y están vigentes en su lista. Un modelo vigente de NVIDIA fuera del catálogo ya no se sustituye por el predeterminado.

- 2026-12-02 — Social Hub: se escribe un spec por fase; la fase 1 (`social-hub-fase-1`) cubre Instagram y Facebook, medios con tope de 8 GB y borrado automático, páginas legales y «Publicar ahora» de una imagen. Dominio fijo `https://www.noxthy.co`; solo el equipo entra al CRM (los clientes siguen con el enlace público de su calendario); la app de Meta arranca en modo desarrollo con cuentas con rol; avisos por el correo ya existente (sin Resend); Prisma en lugar de Drizzle/mysql2 y cuid en lugar de UUID, por consistencia con el CRM. Objeción registrada y anulada: Metricool/Buffer como alternativa de pago.
- 2026-12-02 — Social Hub fase 1 aprobado: correo de contacto `info@noxy.digital`; solo administradores desconectan cuentas y borran datos.
- 2026-12-02 — Social Hub fase 1 clarificado: límites de imagen por red verificados; limpieza perezosa de 24 h para subidas abandonadas hasta que exista el reloj de la fase 2.
- 2026-12-02 — Plan Social Hub fase 1: publicación síncrona (sin máquina de estados hasta la fase 2, con columnas ya previstas); sin selector de páginas tras OAuth; rutas públicas de Meta por firma; ventana de reintento de 7 días; avisos de espacio con reinicio por histéresis de 5 puntos; `instagram_manage_insights` se pide en la fase 3.
- 2026-12-02 — Social Hub fase 1, tras el análisis: las rutas públicas de Meta pasan a `app/api/public/social/meta/*` (P11/P18); al borrar un cliente de contenido se purgan sus archivos del almacenamiento (pantalla y MCP); `SocialAuditLog` se usa (desconexión, eliminación/desautorización de Meta, purga de cliente, envío incierto); líneas base medidas: 703 pruebas / 0 fallos, 52 errores de tipos.
- 2026-12-02 — Constitución v1.0.1 (PATCH): líneas base P5 (0 fallos, 703 tests) y P7 (52 errores). Aceptadas por la dueña también las columnas y firmas adelantadas para la fase 2 del Social Hub.
- 2026-12-02 — T001 Social Hub: `StorageAlert` se borra al reiniciar (sin `clearedAt`), `network`/`status` como texto, `SocialMedia.contentClientId` añadido y `postId` con SetNull. Esquema y SQL escritos sin aplicar.

## 2026-12-02 — Clave del estado OAuth y del cifrado de tokens  (feature: social-hub-fase-1, task: T006)
Context   — el plan decía firmar el estado OAuth con `AUTH_SECRET`; el cifrado de tokens usa `TOKEN_ENC_KEY`.
Options    — (a) `AUTH_SECRET` para el estado; (b) `TOKEN_ENC_KEY` para ambos; (c) una tercera variable.
Decision   — (b), y se rechaza que `TOKEN_ENC_KEY` sea igual a `AUTH_SECRET`.
Why        — una sola variable nueva y cero costo; rotar la sesión no invalida tokens ni conexiones en curso; la prueba de refutación mostró que el respaldo silencioso a `AUTH_SECRET` rompía el aislamiento de claves. Sin AAD en AES-GCM por ahora (riesgo requiere escritura en BD; fase 2 si se quiere).


## 2026-12-03 — «Programar» y calendario entran en la fase 1; el disparador es un cron externo gratis  (feature: social-hub-fase-1, task: T025)
Context   — la dueña pidió elegir fecha y hora al publicar y ver lo programado en un calendario; el spec dejaba la programación para la fase 2. Vercel Hobby no permite crons cada pocos minutos.
Options    — (a) esperar a la fase 2; (b) cron propio de Vercel; (c) cron externo gratuito (cron-job.org) llamando a un endpoint protegido.
Decision   — (c). `GET /api/cron/social-publish` con `Authorization: Bearer <CRON_SECRET>`, cada 5 minutos. A diferencia de los demás crons del proyecto, falla cerrado: sin `CRON_SECRET` responde 503 y no ejecuta nada.
Why        — costo $0 y precisión de 5 minutos. Fallar cerrado evita que un endpoint que publica en redes quede abierto por un olvido de configuración. Presupuesto de 12 s para empezar publicaciones nuevas, porque publicar puede tardar ~45 s y `maxDuration` es 60.

## 2026-12-03 — Errores de configuración con nombre y listar cuentas sin claves de Meta  (feature: social-hub-fase-1, task: T019)
Context   — la pantalla mostraba «No se pudieron leer las cuentas» sin decir que faltaban `META_APP_ID`/`META_APP_SECRET`, y listar cuentas exigía esas claves sin usarlas.
Options    — (a) dejar el error genérico; (b) devolver el mensaje crudo de la excepción; (c) error tipado que solo lleva nombres de variables, más un catálogo fijo de causa y pasos.
Decision   — (c): `SocialConfigError` → 503 `{code:"config", missing:[nombres]}`; `helpFor` traduce cada situación a causa y pasos; botón «Explicación con IA» que envía solo acción, código y nombres de variables. `connectService({needsMeta:false})` para solo leer.
Why        — la persona necesita saber qué hacer; el mensaje crudo puede filtrar datos (constitución #12). Los pasos fijos funcionan aunque la IA no responda.

## 2026-12-03 — `/api/public/**` y `/api/cron/**` son públicos por prefijo  (feature: social-hub-fase-1, task: T020)
Context   — la prueba de acceso mostró que `permissions.ts` trata como públicas todas las rutas bajo esos dos prefijos.
Decision   — no se cambia (afecta a todo el CRM). Cada ruta nueva bajo esos prefijos debe autenticarse sola: el cron con `handleCron`, los avisos de Meta con la firma. `access.test.ts` fija la lista exacta de rutas públicas de Social Hub, así una nueva obliga a decidir.
Why        — cambiar el prefijo rompería los crons y formularios públicos existentes; la prueba cubre el riesgo en Social Hub.

## 2026-12-04 — Fase 2: esperas de reintento, clase del fallo y un solo reloj  (feature: social-hub-fase-2, task: T102–T108)
Context   — el spec pedía 3 intentos con esperas «5 min, 30 min y 2 h»; con 3 intentos en total solo hay 2 esperas. Además, borrar de inmediato un video que la red rechazó (y no reintentar lo incierto) exige saber de qué clase fue el último fallo.
Options    — (a) tres esperas y 4 intentos; (b) 3 intentos con dos esperas; (c) inferir la clase del fallo por los intentos y el texto del error.
Decision   — (b) y una columna `failKind` (PERMANENT | TRANSIENT | UNKNOWN | RECONNECT) más el valor `SOCIAL_POST_FAILED` del enum de notificaciones. Los pasos diarios y las consultas de video cuelgan del mismo cron de 5 min; no se añade un segundo trabajo en cron-job.org.
Why        — respeta «3 intentos en total» del spec y de la fase 1; la clase explícita evita borrar o reintentar por una deducción frágil; un solo reloj no añade pasos manuales ni otro secreto. La migración es aditiva y reversible.

## 2026-12-04 — Fase 2: límites de formato leídos de la documentación oficial de Meta  (feature: social-hub-fase-2, task: T101)
Context   — el spec dejó los límites de Meta como pregunta abierta y las fuentes de terceros se contradecían.
Decision   — se aplican solo los números que la documentación oficial afirma (Reel de Instagram 3 s–15 min y ≤ 300 MB; historia de video 3–60 s y ≤ 100 MB; Reel de Facebook 3–90 s). Lo que no dice (video normal de Facebook, tipos de cuenta para historias) no se rechaza de antemano: lo rechaza Meta y se traduce su motivo. Carrusel de 2 a 10 por decisión de la dueña (Instagram admite 20).
Why        — un límite inventado rechazaría publicaciones válidas; un límite omitido solo se descubre al enviar, con un motivo claro.

## 2026-12-04 — Fase 2: migración aplicada a la base compartida  (feature: social-hub-fase-2, task: T104)
Context   — la base local y la de producción son la misma; el código de la fase 2 lee columnas nuevas.
Decision   — con el OK explícito de la dueña se aplicó la migración aditiva (6 sentencias) antes de cualquier despliegue. Antes se leyó la base para confirmar que no había nada de la fase 2 y que las tablas `Social*` estaban vacías.
Why        — aplicar primero evita que el publicador falle en producción; es aditiva y tiene reversa (`down.sql`).

## 2026-12-04 — Fase 2: el listado de R2 informa la fecha de cada archivo  (feature: social-hub-fase-2, task: T111)
Context   — «huérfano de más de 24 h» no se puede decidir sin saber cuándo se guardó el archivo; el listado de la fase 1 solo traía clave y tamaño.
Options    — (a) borrar todo archivo sin fila, sin margen; (b) llevar una tabla propia de fechas; (c) leer `LastModified` del listado de R2.
Decision   — (c): `list` devuelve `lastModified`, nulo si no llega o es ilegible, y un archivo sin fecha nunca se borra. Tope de 100 borrados por pasada y solo claves con la forma `social/<org>/<cliente>/<archivo>`.
Why        — (a) arriesga borrar una subida en curso; (b) añade una tabla que duplica lo que R2 ya sabe. El tope y la forma de la clave acotan el daño de un error de lógica.

## 2026-12-04 — Fase 2: tareas diarias con reclamo y devolución de la marca  (feature: social-hub-fase-2, task: T111)
Context   — la revisión de acceso y la reconciliación corren una vez al día colgadas del reloj de 5 min; si fallan, no deben esperar otras 24 h, y dos llamadas a la vez no deben duplicarlas.
Decision   — `SocialJobRun` se reclama de forma atómica antes de correr y se devuelve a su valor anterior si la tarea falla o queda a medias. Una falta de configuración (por ejemplo, sin claves de Meta) se informa por nombre y no ensucia el registro.
Why        — evita tanto la doble ejecución como perder un día; mantiene la regla de no añadir otro trabajo externo.


## 2026-12-04 — Borrar publicaciones también en las redes y en R2  (feature: social-hub-fase-2, post-cierre)
Context   — El usuario pidió poder borrar contenido y que se borre también en redes y en Cloudflare. R2 ya se vacía solo al terminar todos los destinos; lo nuevo es borrar lo publicado en la red y el registro.
Options    — (a) borrar solo local; (b) borrar en red y, si falla, dejar todo igual y avisar; (c) borrar local aunque la red falle.
Decision   — (b) con salida explícita «Borrar solo del CRM». `DELETE /api/social/posts/:id` borra en Facebook/Instagram (`DELETE /{id}` con el token de cada cuenta), luego archivos de R2 y por último el registro; `?scope=crm` omite las redes. Si una red falla (acceso vencido, sin permiso, caída) no se borra nada local y se lista cuál; reintentar es seguro porque «ya no existe» cuenta como borrado. Programadas y borradores siguen el camino de cancelar. No se borra mientras se publica o la red procesa. Sin migración: la auditoría guarda el evento `POST_DELETED` como texto.
Why        — Si se borrara el registro con la publicación aún viva en la red, el CRM perdería la única referencia para borrarla después. Facebook se borra con `pages_manage_posts` (ya pedido). Instagram añadió borrado por API en dic-2025 pero el permiso exacto no está confirmado y hoy no se pide `instagram_manage_contents`; si Meta lo rechaza, el aviso lo dice y queda «solo del CRM». Agregar el permiso exigiría reconectar cuentas y nueva revisión de Meta: decisión pendiente del usuario.

## 2026-12-04 — Detalle saneado de los errores de Meta por destino  (feature: social-hub-fase-2, post-cierre)
Context   — Un Reel fallido quedó con «Meta rechazó la publicación (código 100)» y nada más: el subcódigo y el mensaje de Meta no se guardaban, así que no se pudo diagnosticar. Esa causa histórica no es recuperable sin una llamada nueva a Meta, que podría publicar el contenido; no se hizo.
Options    — (a) guardar la respuesta cruda; (b) guardar solo los campos conocidos, saneados y con tope; (c) seguir solo con el texto corto.
Decision   — (b). `meta-error-detail.ts` extrae `code`, `error_subcode`, `type`, `message`, `error_user_title`, `error_user_msg`, `fbtrace_id`, `is_transient` y el estado HTTP; recorta cada texto (300/120/60), quita credenciales (pares clave=valor, Bearer, tokens `EA…`, textos opacos largos, parámetros de URL) y el token literal de la cuenta, y descarta cualquier campo desconocido. Se guarda como JSON en `SocialPostTarget.errorDetail` (TEXT, NULL; migración `prisma/sql/social-hub-meta-error-detail.*.sql`, sin aplicar). El `error` corto se conserva y ahora lleva el subcódigo; sin subcódigo ni mensaje dice «la causa es indeterminada» y nunca atribuye la causa a token, bloqueo o límite. Cada cierre del destino reemplaza el detalle (un éxito lo limpia). La API devuelve el detalle ya validado, nunca el texto guardado. Social Hub muestra resumen, qué hacer según la clase del fallo y un panel «Detalles técnicos».
Why        — Un diagnóstico necesita lo que Meta dijo, no una interpretación. Se interpreta solo con evidencia (códigos 190/102/10/2xx ya pedían reconectar; `is_transient` solo si Meta lo marca). Los reintentos no cambian: lo permanente no se reintenta, lo incierto tras enviar «publicar» nunca se reintenta solo (protege de duplicados) y los 409 siguen igual.
Cambio de invariante — Antes, dos pruebas exigían que el mensaje de Meta no apareciera en ninguna parte del resultado del proveedor. Ahora esa regla vale para el texto corto (`reason`/`error`); el mensaje de Meta solo viaja en el detalle saneado. Se ajustaron esas dos aserciones a propósito.
- 2026-12-04 — Social Hub fase 0 multi-red (`social-multired-fase-0`): alcance «aislamiento y seguridad» elegido por la dueña (filtro por red, falla cerrada, lista única de redes, UI sin asumir Meta, regresión de Meta). Credenciales renovables, renovación concurrente, cuotas, borrado por proveedor y reportes por red se difieren a la fase de YouTube. Objeción registrada y parcialmente acogida: la fuga es latente y diseñar la interfaz común con un solo proveedor es prematuro. Sin migraciones.
- 2026-12-05 — Social Hub fase 0 clarificado (`social-multired-fase-0`): cuenta de red no atendida visible pero no usable (icono neutro, aviso «Red no disponible», se puede desconectar, no se elige para publicar); las cuentas no atendidas se excluyen del lote de revisión para no desplazar a las de Meta y su omisión se audita una vez por cuenta; publicar y borrar en redes entran al alcance (destino programado de red no atendida → fallido sin reintentos); se exige comprobar en producción que no hay cuentas de otra red antes de desplegar.
- 2026-12-07 — Plan Social Hub fase 0 multi-red: la guarda de red vive en un único envoltorio del proveedor de Meta (`withNetworkGuard`) y no repartida en el publicador; filtro por red en la consulta de revisión de acceso y de métricas; lista única de redes en `networks.ts` con coincidencia exacta (sin normalizar mayúsculas); lo omitido se audita con el evento nuevo `NETWORK_UNAVAILABLE` una vez por cuenta (usa `targetId`=cuenta, sin migración); la lógica de pantalla se extrae a funciones puras porque el repo no prueba el render de TSX; la consulta previa a producción es condición de despliegue.
- 2026-12-07 — Rediseño de /contenido/videos (FTD `videos-rediseno-panel`): los datos de ejemplo viven solo en memoria (la base es producción); un único selector de periodo (30 días por defecto) y de cliente (recordado en el navegador) gobierna resumen, hoja y redes; las portadas se sirven por `/api/social/metrics/thumbnail/:id` (permiso «insights», atado a la organización, solo HTTPS de servidores de Meta, tope 5 MB) para no exponer enlaces ni abrir SSRF; la marca del reporte PDF (plantilla, fondo, colores, logos) y la marca de cada cliente se guardan en el navegador, no en la base, hasta que haga falta compartirlas con el equipo; la portada se describe una sola vez (`report-cover.ts`) y la dibujan el PDF y la vista previa.
- 2026-12-18 — Spec `inicio-hoy` (borrador): tras critique 22/40 y audit 13/20 de Inicio, la dueña eligió «que Inicio guíe» con franja fija «Hoy» + widgets debajo. «Hoy» sustituye la frase de estado del saludo (objeción registrada: sumarla subiría la carga). Fuentes: tareas propias (vencidas y de hoy) y, de toda la organización, seguimientos de deals, contenido atrasado y citas de hoy, porque solo las tareas tienen responsable en el esquema; dar responsable al resto queda diferido a su propia spec. Acción: ir + marcar hecho en tareas y seguimientos. Los arreglos técnicos del audit y los de texto/color/a11y del critique van por FTD aparte. Flujo con aprobación en cada fase.
- 2026-12-18 — Spec `inicio-hoy` aclarada: seguimiento hecho = sin seguimiento pendiente + actividad «Seguimiento hecho» (Deshacer revierte ambas); la franja de cifras agrupa los KPI que cada persona ya elige; «Marcar hecho» solo con permiso de edición del módulo.
- 2026-12-18 — Plan `inicio-hoy`: «Hoy» se carga fuera de `fetchDashboardData` con caché propia por persona (`today:<org>:<user>`), porque la caché del panel es por organización y mostraría tareas ajenas; «Seguimiento hecho» usa `ActivityType.NOTA` con descripción literal, sin migración; completar/deshacer seguimiento en una ruta transaccional nueva (`POST /api/deals/[id]/follow-up`); «puede editar» = tiene el permiso del módulo (el CRM no distingue ver/editar); los KPI se marcan `kind: "stat"` y se pintan con `StatStrip`; el saludo deja de pedir `greetingSummary`/`upcomingAppointments` como claves obligatorias.
- 2026-12-18 — `inicio-hoy` tras analyze (BLOCKED 1C/1H): la dueña retira el criterio de «ver sin editar» (el CRM no separa permisos; separarlo queda diferido) y acepta que contenido lleve al calendario del cliente. Plan corregido: 22 KPI como cifras, citas canceladas fuera, «hoy» por día en la zona de la organización, «Hoy» nunca desde caché y sin acciones si la BD cae, «Deshacer» en una región propia role=status, ruta de seguimiento con zod + jsonFromUnknownError y deshacer acotado a la actividad recién creada, comprobaciones con las líneas base de la constitución. F14 (ruta del registro de decisiones en la constitución) queda anotado sin cambiar.
- 2026-12-18 — Plan `inicio-hoy` tras la segunda lectura de analyze (PASS): «Hoy» se carga sin ninguna caché (ni `withDbFallback`); con la BD caída se muestra «No se pudo cargar Hoy» sin filas ni acciones. El aviso visual sale sin acción; «Deshacer» solo en la región role=status de «Hoy».
- 2026-12-18 — Constitución v1.0.2 (PATCH): línea base de eslint (P8 y Definition of Done) de 572 a 621 errores, medida con el comando de P8 (744 problemas). Aprobado por la dueña (inicio-hoy, Q2).

## 2026-12-19 — Rama `inicio-vistas` y aprobación humana para fusionar  (feature: inicio-vistas)
Context   — La regla 15 manda commits directo a `main`; esta feature cambia el esquema (tier 2) y cada push a `main` despliega en Vercel.
Options    — (a) directo a `main`; (b) rama `inicio-vistas` en worktree, fusión local con aprobación de la dueña; (c) enmendar la regla 15.
Decision   — (b). Sin enmienda por ahora: es una excepción por riesgo tier 2, no un cambio de regla.
Why        — Una migración mal aplicada afecta a todas las personas; la rama permite tres refutadores y aprobación humana antes de integrar, y el SQL lo aplica la dueña antes de desplegar.

## 2026-12-19 — Bloqueo por persona y READ COMMITTED en las vistas  (feature: inicio-vistas, task: T004)
Context   — El tope de 8 y «no borrar la última» se contaban con una lectura simple; dos peticiones simultáneas lo superaban. Un primer arreglo con `SELECT … FOR UPDATE` seguía fallando contra MySQL real (9 vistas con tope 8; 0 vistas tras dos borrados) porque el `SELECT` del upsert previo fijaba la instantánea REPEATABLE READ.
Options    — (a) bloqueo por fila de `DashboardPreference` + transacción en `READ COMMITTED`; (b) restricción única o contador en base de datos; (c) aceptar la carrera.
Decision   — (a). La primera operación de cada transacción asegura la preferencia y la bloquea; la transacción se abre en `ReadCommitted`.
Why        — No requiere más esquema y se probó contra MySQL (tres pasadas: 8 filas, 1 aceptada; borrado simultáneo deja 1). El contrato de fuente fija el aislamiento; el comportamiento solo se verificó a mano contra MySQL local.

## 2026-12-19 — `nameKey` pliega acentos y mayúsculas, y el nombre quita invisibles  (feature: inicio-vistas, task: T001)
Context   — «Mi día» y «mi dia» deben contar como el mismo nombre; la unicidad vive en la base (`VarChar(90)`).
Options    — (a) NFD sin marcas combinantes + minúsculas + recorte, calculado en código; (b) confiar en la collation de MySQL; (c) comparar solo mayúsculas.
Decision   — (a). Además, el nombre elimina caracteres de control y de dirección bidi (conserva U+200D por los emojis) y exige un carácter visible.
Why        — La collation no es portable entre entornos. Queda un riesgo conocido: emojis y «ß» pueden dar claves iguales o distintas según la collation de la columna; no se resolvió.

## 2026-12-19 — Crear una vista la abre; borrar vuelve a la anterior  (feature: inicio-vistas, task: T007)
Context   — La spec dice «crea… when la abre» sin decir si se abre sola; adoptar la vista activa del servidor podía saltar a una vista obsoleta.
Options    — (a) abrir la vista nueva y recordarla; (b) dejar la actual; (c) adoptar la guardada en servidor.
Decision   — (a) al crear; al borrar, la siguiente relativa a la vista en pantalla.
Why        — Evita el salto a una vista guardada obsoleta y es lo que la persona espera tras crear. Revisable por la dueña (cola de decisiones, Q5).

## 2026-12-19 — `activeViewId` sin clave foránea  (feature: inicio-vistas, task: T002)
Context   — La vista activa se guarda en `DashboardPreference.activeViewId`.
Options    — (a) columna sin FK; (b) FK con borrado en cascada.
Decision   — (a). Nunca se confía en ese id: siempre se resuelve entre las vistas propias y un id ajeno o colgante cae a la primera.
Why        — Evita acoplar el borrado de vistas a la preferencia antigua y mantiene el SQL de despliegue pequeño y reversible.

## 2026-12-20 — Detalle de cita como línea Antes · Reunión · Después  (feature: cita-detalle-rediseno)
Context   — La dueña rechazó el detalle tras la crítica 23/40: nota como muro, barra con cuatro acciones, datos en pastillas.
Options    — Mesa de seguimiento (tablero) · Antes · Reunión · Después (riel) · Ficha y documento (tres columnas).
Decision   — Antes · Reunión · Después, elegida por la dueña entre tres bocetos con datos reales.
Why        — Sirve antes y después de la reunión con la misma página; pone los pasos por decidir primero sin perder la nota.

## 2026-12-20 — «Agregar las N tareas» incluye las vencidas; «Preguntar a la IA» va en «Más»  (feature: cita-detalle-rediseno)
Decision   — Confirmado por la dueña. Aceptar en bloque se hace tarea por tarea y se detiene en el primer error.
Why        — Una tarea vencida sigue siendo trabajo pendiente; una sola acción principal en la cabecera.

## 2026-12-20 — Detalle de cita en tres columnas  (feature: cita-detalle-rediseno, revisión 2)
Context   — la dueña mandó dos diseños de escritorio y pidió aplicar uno parecido.
Options    — tablero Por decidir · Agregado · Descartado con la nota a la derecha; tres columnas datos · nota · siguientes pasos.
Decision   — tres columnas; la preparación de una cita futura va en la columna de datos; botones con el color del tema.
Why        — la línea apilada obligaba a bajar para ver nota y pasos a la vez; las tres columnas los dejan juntos en escritorio.
Note       — sustituye la decisión anterior de llevar «Preguntar a la IA» a «Más»: el diseño elegido la hace acción principal.

## 2026-12-26 — Papelera con marca en la misma tabla  (feature: documentos-editor-visual, task: T102)
Context   — Lo borrado debe poder recuperarse 30 días, con su historial y relaciones.
Options    — (a) marca de borrado en la página; (b) tabla aparte con copia.
Decision   — (a), con una prueba que falla si alguna lectura no excluye lo borrado.
Why        — No copia datos. El riesgo de olvidar una lectura lo cubre la prueba.

## 2026-12-26 — Carpeta sugerida sin IA externa  (feature: documentos-editor-visual, task: T105)
Options    — (a) reglas y parecido de palabras; (b) preguntar a un modelo.
Decision   — (a).
Why        — Inmediata, sin gasto, sin enviar documentos fuera, y siempre puede dar el motivo.

## 2026-12-26 — Editor con ProseMirror y conversión propia  (feature: documentos-editor-visual, task: T201)
Options    — (a) un editor completo con su conversor de Markdown; (b) ProseMirror con lectura y escritura propias; (c) mejorar la caja de texto.
Decision   — (b). Cada bloque guarda su texto original y solo se reescribe el que se toca.
Why        — La spec exige no cambiar un carácter de lo que no se edita, y los conversores habituales reescriben el documento entero.

## 2026-12-26 — Imágenes de Docs en la base de datos  (feature: documentos-editor-visual, task: T202)
Options    — (a) un almacén de archivos aparte; (b) una tabla en MySQL, como los adjuntos del correo.
Decision   — (b), con tope de 4 MB por imagen.
Why        — No añade un proveedor ni enlaces públicos permanentes, y la imagen se borra con su página.

## 2026-12-26 — Página blanca completa, no una hoja  (feature: documentos-editor-visual, task: T204)
Options    — (a) hoja con borde sobre fondo gris, como en el boceto; (b) página blanca completa, como Notion.
Decision   — (b), pedida por la dueña al ver la entrega 2. Columna de 900 px con 708 de texto, algo más ancha que una carta. El PDF sale en tamaño carta, no en A4.
Note       — sustituye el aspecto de hoja del boceto; lo demás del boceto sigue igual. Los estilos de color tiñen toda la página, no solo una hoja.

## 2026-12-26 — Gráficos y diagramas con dibujo propio  (feature: documentos-editor-visual, task: T302)
Options    — (a) librerías de gráficos y de diagramas; (b) un dibujo propio, el mismo para la pantalla y el PDF.
Decision   — (b). Barras, líneas y dona con una serie; diagramas de pasos y flechas, de arriba abajo.
Why        — Sin peso añadido, sin ejecutar texto de terceros en los enlaces públicos, y el PDF sale nítido.
Note       — los diagramas se guardan en formato Mermaid y los recuadros como los de GitHub, para que se vean también fuera. Lo que el dibujo propio no entiende se queda como código, sin tocar.

## 2026-12-29 — Voz del navegador para el lector  (feature: lector-voz-presentacion)
Options    — (a) ElevenLabs, de pago; (b) Google, Azure o Supertonic, gratis con límite o descarga; (c) la voz incluida en el navegador.
Decision   — (c), elegida por la dueña. Solo se lee lo que ya está en Documentos: sin subir EPUB ni PDF.
Why        — Gratis y sin cuenta.
Note       — riesgo avisado: puede que el cliente no oiga la voz si se comparte solo la pestaña. Se comprueba con el boceto antes de construir.

## 2026-12-29 — Todo el texto a la vista en la presentación  (feature: lector-voz-presentacion)
Options    — (a) cada frase aparece al sonar, como en el boceto; (b) todo el texto en gris y en negro lo que suena.
Decision   — (b), pedida por la dueña al ver la primera versión. Se corrige sobre la frase, y doble clic o clic derecho lleva a la palabra en el documento.
Note       — un clic en otra frase lleva la lectura allí; un clic en la frase en negro la corrige. En libros se dibujan unas 500 frases alrededor y el resto al acercarse. A la dirección de la página solo van números, nunca texto del documento.
