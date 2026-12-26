---
name: Noxy CRM
description: Sistema operativo preciso, confiable y ágil para la gestión diaria de Noxy Digital.
colors:
  action-primary: "#3545D6"
  action-primary-foreground: "#FFFFFF"
  action-secondary: "#5363EE"
  selection-soft: "#7F96F9"
  highlight-lime: "#C8FE37"
  ink-obsidian: "#0B0B18"
  surface-app: "#F5F6FB"
  surface-panel: "#EBEDFA"
  surface-elevated: "#FFFFFF"
  text-secondary: "#6B7184"
  text-secondary-strong: "#555B6E"
  border-subtle: "#DCDFE6"
  placeholder: "#555B6E"
typography:
  headline:
    fontFamily: "Open Sauce Two, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Open Sauce Two, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "Open Sauce Two, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Open Sauce Two, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.01em"
rounded:
  control: "10px"
  surface: "12px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.action-primary}"
    textColor: "{colors.action-primary-foreground}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.surface-panel}"
    textColor: "{colors.ink-obsidian}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
    height: "44px"
  input:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.ink-obsidian}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "10px 12px"
    height: "44px"
  card:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.ink-obsidian}"
    rounded: "{rounded.surface}"
    padding: "20px"
  navigation-active:
    backgroundColor: "{colors.surface-panel}"
    textColor: "{colors.action-primary}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
  chip-highlight:
    backgroundColor: "{colors.highlight-lime}"
    textColor: "{colors.ink-obsidian}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "4px 8px"
---

# Design System: Noxy CRM

## Overview

**Creative North Star: "El Centro de Operaciones Noxy"**

La interfaz funciona como un centro de operaciones luminoso y preciso: la información domina, los controles se reconocen sin aprendizaje y la identidad Noxy aparece en los lugares que orientan una decisión. La composición es restringida, plana por defecto y densa cuando el trabajo lo exige, con ritmo suficiente para escanear sin fatiga.

El sistema rechaza explícitamente los clones de Notion, las plantillas SaaS genéricas, el glassmorphism, las tarjetas repetidas y el movimiento sin propósito. El movimiento existe para orientar (entradas escalonadas breves) y para responder (hover y pulsación), nunca como adorno. La personalidad surge de Open Sauce Two, la relación entre Jazmín, Lavanda y Obsidiana, y el uso escaso de Índigo, Azul Recuerdo y Lima.

**Key Characteristics:**

- Jerarquía clara y densidad operativa.
- Una sola gramática de componentes.
- Acentos saturados limitados a acciones y selección.
- Bordes y capas tonales antes que sombras.
- Respuesta inmediata, accesible y predecible.

## Marco claro

El shell autenticado es un **marco en «L»**: la navegación lateral y la barra superior comparten el fondo `surface-sidebar` del tema activo (Lavanda en Noxy Índigo) y encuadran una **hoja de contenido** `surface-app` de esquinas rectas, pegada a los bordes del marco, con una línea fina continua (`border-line`) en sus lados superior e izquierdo a partir de 1024px. El marco es claro en todos los temas; la hoja es lo que separa la navegación del trabajo.

- **Navegación (actualizado 2026-12-18, segunda crítica de impeccable):** sidebar de 272px. Bajo el buscador, los **modos** (Trabajo, Ventas, Correo, Biblioteca, Contenido) en una franja gris: los inactivos son iconos; el activo es una ficha blanca con sombra suave que dice su nombre. Un modo que no está abierto lleva un punto (rojo, ámbar o índigo, según lo más urgente) si tiene algo pendiente, y el lector de pantalla lo oye en la etiqueta («Contenido, 8 piezas de contenido atrasadas»). Debajo, la lista plana del modo y «Recientes» (hasta 4 fichas o pantallas de otros modos). El Asistente vive en Contenido (⌘J lo abre desde cualquier pantalla); en sus pantallas la barra enseña solo los chats, bajo una fila discreta «‹ Menú de Contenido» (gris, sin recuadro, como «Volver al CRM» en Ajustes) que devuelve a ese menú; allí, la fila «Asistente · Ver chats» regresa a los chats. Un solo control, «Buscar o preguntar» (⌘K), sirve para las dos cosas: al abrirlo, «Preguntar al asistente» es la primera opción (sin permiso de asistente dice «Buscar»). El icono del asistente es la carita (`SmileIcon`), como la que flota, que enseña su nombre al acercarse. Con la barra contraída, dentro del asistente hay un «+» de «Nuevo chat». Un modo de un solo destino (Correo) muestra directamente su lista propia. Elegir un modo (clic, Intro o ⌥1…⌥5) abre su primera pantalla (Trabajo → Inicio, Ventas → Pipeline…); si ya estás en una pantalla de ese modo, solo vuelve a su lista. Las flechas solo mueven el foco entre modos (decisión de la dueña, 2026-12-17). «Recientes» ya incluye pantallas, no solo fichas. El mini calendario solo sale en los calendarios de Contenido. Si los avisos no cargan, una línea lo dice con «Reintentar». En el menú de cuenta, las marcas quedan detrás de «Cambiar de marca». Arriba, contraer (siempre en la esquina superior izquierda) y las notificaciones. ⌘B contrae a un riel de 64px con el mismo orden: contraer, buscar, avisos, franja de modos (vertical), destinos y la marca al pie. Medidas en tokens `--sb-*` (`globals.css`): eje de iconos a 32px, texto a 50px, filas de 36px que se tocan en escritorio (44px en táctil).
- **Destino activo:** pastilla `nav-active` del tema (dibujada en `::before`), texto e icono en `--nav-active-ink` y peso 600. Sin barra izquierda: el fondo y el peso son las dos señales. Una sola pastilla por pantalla: en Correo la lleva la carpeta; el filtro de cuenta usa una palomita.
- **Cuenta y marca:** una tarjeta al pie (isotipo de la marca, su nombre y la persona); en el riel, el isotipo con la foto en su esquina, en el mismo sitio. Su menú: Tus marcas, Nueva marca, Perfil, Equipo (admins), Ajustes, Tema y «Cerrar sesión» en tinta negativa. Modelos de IA vive en Ajustes. Tras cambiar de marca, un aviso ofrece «Volver a …». Esc cierra el menú aunque se haya abierto con clic.
- **Asistente:** la barra está fijada por defecto y la preferencia se guarda en `localStorage`; navegar no la desfija. Fijar y soltar están en la cabecera de la barra.
- **Móvil:** barra superior sólida en `surface-sidebar`. La barra inferior es una cápsula flotante **plana y opaca** (`surface-elevated` con `border-line`, sin vidrio ni sombra); el destino activo usa la pastilla `nav-active`. Ofrece Inicio, tres secciones (por defecto Citas, Contenido y Correo; cada persona puede cambiarlas) y «Más», que abre la navegación completa en un panel.
- **Encabezado de página en móvil (<640px):** una sola fila con título, número y acciones. El subtítulo se oculta salvo que dé información que no está en otro sitio (pendientes, avisos, datos de la ficha, saludo: `subtitleOnMobile`). El botón principal se acorta al verbo con «+» (`<ShortLabel>`: «+ Agregar», «+ Nueva»); el lector de pantalla sigue oyendo la acción completa.
- **Pipeline en móvil y tableta:** por defecto, una lista de deals agrupada por etapa (una fila por deal, de 56px); el tablero queda a un toque con el selector «Lista / Tablero», que se recuerda. En escritorio siempre se ve el tablero.
- **Cabecera de página:** título (Headline), una línea de contexto con las cifras clave y como máximo una acción primaria Índigo.
- **Cifras clave:** una franja dividida, no tarjetas sueltas; cifras con `tabular-nums` y, en Inicio, el icono del widget en gris junto a la etiqueta.
- **Inicio (2026-12-26, petición de la dueña):** desde `xl`, «Hoy» ocupa dos tercios y el primer widget de la vista el tercio restante; se elige reordenando. Los demás van en filas de tres o de dos, sin huecos. Por debajo de `xl` todo se apila con «Hoy» primero.
- **«Hoy» sin pendientes (2026-12-26):** «Estás al día» centrado, con una marca verde que aparece y se traza una sola vez (560ms, sin bucle; quieta con movimiento reducido).
- **Gráficos de Inicio:** solo con datos que el widget ya carga, con el valor escrito y diciendo qué mide la barra. Sin tendencias inventadas para cifras sin historial.
- **Lista y tablero:** filas de al menos 56px con un divisor entre filas; en menos de 1024px las tablas pasan a filas apiladas. Las columnas del tablero son Lavanda con tarjetas blancas planas.
- **Lima** se reserva para lo urgente o nuevo (chips «Nuevo hoy», «Atender hoy») con texto Obsidiana; nunca como indicador sobre el marco claro (1.02:1 sobre Lavanda).

## Colors

La paleta Noxy combina un núcleo frío y luminoso con Obsidiana para estructura y Lima para énfasis excepcional.

### Primary

- **Confianza Índigo:** acción principal, foco visible, selección fuerte y enlaces críticos.
- **Púrpura Discord:** acción secundaria y acentos interactivos que requieren menor prioridad.
- **Azul Recuerdo:** fondos seleccionados y señales suaves, siempre con texto Obsidiana.

### Secondary

- **Grafiti Lima:** resaltados puntuales, badges importantes y confirmaciones de marca con texto Obsidiana. Nunca se usa como texto ni con blanco.

### Neutral

- **Obsidiana Negra:** texto, iconos y controles de máxima prioridad.
- **Blanco Jazmín:** fondo principal de la aplicación.
- **Lavanda Relajación:** sidebar, toolbars y agrupaciones secundarias.
- **Blanco elevado:** contenido que necesita separación real del fondo.
- **Ansiedad Gris:** texto secundario solo sobre blanco o Jazmín.
- **Gris accesible:** texto secundario y placeholder sobre superficies tintadas.
- **Borde Plata:** divisores y contornos derivados de Plata Apple para mantener contraste sin ruido.

**The Restricted Accent Rule.** Los colores saturados ocupan como máximo aproximadamente el 10% de una pantalla operativa. La rareza del acento conserva su significado.

**The Contrast Pair Rule.** Índigo y Discord aceptan texto blanco; Azul Recuerdo y Lima siempre utilizan Obsidiana.

### Personal Themes

La interfaz privada ofrece diecinueve combinaciones claras con identificadores estables (la fuente es `src/lib/crm-themes.ts`):

- **Identidad Noxy:** `noxy-indigo` (Noxy Índigo, por defecto), `noxy-obsidian`, `noxy-discord`, `noxy-memory`, `noxy-lime`, `noxy-lavender`, `noxy-jasmine`, `noxy-silver`, `noxy-soft-indigo` y `noxy-monochrome`.
- **Gama ampliada:** `noxy-ocean`, `noxy-forest`, `noxy-sky`, `noxy-sand`, `noxy-sunset`, `noxy-coral`, `noxy-rose` y `noxy-slate`.
- **Neutra con azul vivo:** `noxy-crisp` (Nítido, 2026-12-26): fondo gris neutro, acción casi negra `#1F1F1F` y azul `#2F86FF` en foco, selección y barras. Ese azul con texto blanco se queda en 3.5:1, así que nunca es fondo de botón. En oscuro su matiz sale del azul del foco.

Cada tema claro tiene una versión oscura que se calcula a partir de su color y no se escribe a mano. La preferencia pertenece al usuario y se sincroniza entre dispositivos. Un tema nuevo cumple las mismas reglas que todos: solo redefine roles semánticos, pasa los contrastes AA y no repite el gris secundario en el botón principal.

Cada tema redefine únicamente roles semánticos de superficie, navegación, texto, acción y foco. `action-primary-foreground` cambia entre blanco y Obsidiana para mantener WCAG AA. `action-primary` nunca repite el color del texto secundario ni del placeholder, para que el botón principal no parezca deshabilitado (Plata usa grafito `#2B2F3A`; lo protege `crm-themes.test.ts`). Éxito, advertencia, error, integraciones, gráficas, categorías, colores guardados, documentos y rutas públicas quedan fuera de la personalización.

**The Private-Scope Rule.** Los temas personales envuelven solo el shell autenticado. Formularios, agendas, cotizaciones y documentos compartidos conservan Noxy Índigo para ofrecer una experiencia consistente a clientes externos.

## Typography

**Display Font:** Open Sauce Two (with system-ui fallback)  
**Body Font:** Open Sauce Two (with system-ui fallback)  
**Label/Mono Font:** Open Sauce Two para etiquetas; monospace del sistema únicamente para código y valores técnicos.

**Character:** Una sola sans humanista mantiene continuidad entre datos, controles y comunicación pública. Los pesos crean jerarquía sin introducir una segunda voz.

### Hierarchy

- **Headline** (600, 24px, 1.25): títulos principales de página; espaciado mínimo de -0.02em.
- **Title** (600, 16px, 1.4): encabezados de panel, sección y modal.
- **Body** (400, 14px, 1.5): interfaz y contenido; el texto corrido se limita a 65–75ch.
- **Control** (500, 14px, 1.4): botones, campos y navegación.
- **Label** (600, 12px, 1.4): etiquetas y metadatos; mayúsculas solo cuando el significado lo exige.

**The One-Family Rule.** Open Sauce Two es obligatoria en toda la interfaz y superficies públicas. Solo los temas editoriales elegidos por el usuario y las exportaciones pueden usar otra familia.

**The Twelve-Pixel Floor.** Ningún texto funcional baja de 12px. Si una etiqueta necesita ser más pequeña para caber, debe reescribirse o redistribuirse.

## Motion

El movimiento comunica jerarquía, respuesta y cambio de estado. Solo anima `transform` y `opacity`, y solo cuando `prefers-reduced-motion` no pide lo contrario.

- **Entradas escalonadas:** al montar una pantalla, sus bloques entran con `opacity` y un desplazamiento de 8px, con 40ms entre bloques y 280ms de duración; la secuencia completa dura menos de 500ms. No se repiten al filtrar, paginar ni reordenar.
- **Hover:** las tarjetas enlazadas suben 1px. **Pulsación:** los botones bajan 1px.
- **Sidebar (2026-12-18):** al elegir un modo, la ficha blanca se desliza hasta él (`clip-path`), los iconos se recolocan (FLIP) y su nombre aparece; la lista entra desde el lado del modo elegido, escalonada (máx. 6 filas). Al elegir un destino de la misma lista, el resaltado viaja de la fila anterior a la nueva. 220–300ms con `--ease-enter`; con movimiento reducido, cambio inmediato. Código: `useSidebarMotion`. Al cambiar de pantalla, el contenido de la hoja entra con opacidad y 4px (220ms, `useContentTransition`); la pantalla de carga espera 160ms para no destellar. El marco (sidebar incluida) es uno solo para todo el CRM, Inicio incluido: nunca se desmonta al navegar.
- **Tablero:** las tarjetas se animan hasta su sitio al arrastrarlas; la tarjeta en arrastre usa la sombra de overlay.
- **Formulario público** (`/form/:id`): sin ningún movimiento, bajo cualquier preferencia.

## Elevation

La profundidad se expresa mediante capas tonales, separación y bordes. Las superficies permanecen planas en reposo; dropdowns, modales y overlays pueden usar una sombra estructural corta sin combinarla con un borde decorativo.

### Shadow Vocabulary

- **Overlay estructural** (`0 8px 8px rgba(11, 11, 24, 0.10)`, token `--shadow-overlay`, clase `shadow-overlay`): dropdowns, menús flotantes, modales y la tarjeta en arrastre únicamente. Nunca se escribe el valor a mano.
- **Sin excepciones:** «Nuevo correo» es plano con borde sobre su velo, y la barra inferior móvil no lleva cristal ni sombra (retiradas el 2026-12-16).

**The Flat-by-Default Rule.** Una tarjeta en reposo no utiliza sombra. Si un elemento combina borde con una sombra de blur mayor a 8px, el tratamiento es incorrecto.

## Components

Los componentes son familiares, sobrios y consistentes; cada estado responde con la misma gramática visual.

### Buttons

Todo botón de acción usa `<Button>` de `src/components/ui` (`variant` primary o secondary, `size` md o sm, `loading`). Los enlaces con aspecto de botón usan `buttonClass()` del mismo sitio; `btnPrimary` de `src/lib/crm-ui.ts` deriva de ella. No se dibujan botones con clases sueltas.

- **Shape:** esquinas modernas y contenidas (10px); altura mínima de 40px en escritorio y 44px en móvil. Vale para todo lo que comparte fila: botones, enlaces con aspecto de botón, iconos, listas y campos. La regla global está en `crm-framed.css` y pisa las utilidades: mide siempre dentro de `.noxy-product-frame`. Excepción: acciones `xs` (32px) en filas densas.
- **Primary:** usa `action-primary` con su `action-primary-foreground` accesible, peso 600 y padding horizontal de 16px.
- **Hover / Focus:** el hover usa la variante secundaria del tema; el foco exterior mantiene 2px con offset de 2px y transición funcional de 180ms.
- **Secondary / Ghost:** Lavanda u origen transparente con Obsidiana; nunca simulan una acción primaria.

### Chips

- **Style:** píldora solo para estados y filtros; Lavanda para neutral, Lima para énfasis excepcional.
- **State:** la selección añade contraste de texto o fondo, nunca depende solo de un punto de color.

### Cards / Containers

- **Corner Style:** curva contenida (12px).
- **Background:** blanco elevado sobre Jazmín; Lavanda para panel secundario.
- **Shadow Strategy:** plana por defecto.
- **Border:** Borde Plata cuando la separación tonal no sea suficiente.
- **Internal Padding:** 16–24px según densidad.

### Inputs / Fields

- **Style:** blanco, borde sutil, altura mínima de 44px y esquinas de 10px.
- **Focus:** borde y anillo Índigo visibles sin desplazar el layout.
- **Error / Disabled:** texto cercano al campo, icono o copy además del color; el estado disabled conserva legibilidad.

### Navigation

- La estructura y el estado activo se describen en **Marco claro**. Hover sobre el marco es una tinta blanca suave. En móvil, el objetivo táctil mínimo es 44px y la jerarquía no cambia.

### Public Form

- Comparte tokens y controles con el constructor. No contiene spinners, escalas, rebotes, entradas, rotaciones ni transiciones; los cambios son instantáneos y los estados de carga se anuncian con texto estático.

## Do's and Don'ts

### Do:

- **Do** usar Obsidiana para jerarquía, Índigo para acciones y Lavanda para agrupación.
- **Do** mantener texto secundario con contraste WCAG AA y usar el gris accesible sobre Lavanda.
- **Do** separar contenido con espacio, alineación y divisores antes de crear otra tarjeta.
- **Do** implementar default, hover, focus, active, disabled, loading y error en cada control.
- **Do** usar entradas escalonadas breves al montar una pantalla y respuesta de hover y pulsación, siempre dentro de `prefers-reduced-motion: no-preference`.
- **Do** respetar `prefers-reduced-motion` en todo el CRM y eliminar movimiento completamente en `/form/:id`.

### Don't:

- **Don't** crear clones de Notion ni plantillas SaaS genéricas con gradientes decorativos o glassmorphism.
- **Don't** anidar tarjetas, repetir grids de tarjetas idénticas ni combinar borde con sombra amplia.
- **Don't** usar redondeos superiores a 16px en tarjetas o campos.
- **Don't** volver a usar `backdrop-filter`, vidrio ni marcos oscuros en el shell.
- **Don't** usar etiquetas funcionales menores de 12px ni abusar de mayúsculas con tracking amplio.
- **Don't** añadir rebotes, bucles infinitos, parallax ni animaciones que no orienten o respondan; nada anima propiedades de layout.
- **Don't** reemplazar colores semánticos, de integraciones, visualizaciones o configurados por usuarios con la paleta de marca.

## Registro de enmiendas

| Fecha | Cambio | Por qué |
|---|---|---|
| 2026-11-05 | Lenguaje del shell **marco claro**: marco en «L» con `surface-sidebar`, hoja de contenido, navegación plana con submenús contextuales, barra inferior con «Más», tinta del destino activo por tema. Nueva sección Motion con entradas escalonadas, hover y pulsación; se retira la prohibición de secuencias de entrada. Radios de la implementación alineados a 10/12px y ninguno por encima de 16px. | Rediseño aprobado por el dueño (spec `rediseno-obsidiana-estructural`): la interfaz se veía genérica, poco moderna y con jerarquía débil. |

| 2026-11-08 | Radios más redondos (control 14px, superficie 20px, ninguno por encima de 24px) y hoja de contenido con esquina recta; el sidebar usa bordes `border-line` como las tarjetas. | Pedido del dueño: el CRM debe verse uniforme y más redondeado, con la hoja recta contra el marco. |
| 2026-11-08 | Superficie a 28px; la hoja se pega a los bordes con una línea fina continua (sin margen ni radio). | Pedido del dueño. |
| 2026-11-08 | Se revierte el aumento de radios (control 10px, superficie 12px, dentro del marco 6/8px); se conserva la hoja recta con línea fina. | El dueño probó radios mayores y se veían raros en las tarjetas. |
| 2026-12-15 | «Marco claro» describe la hoja con esquinas rectas y línea fina superior e izquierda, como en el código. Se regenera `.impeccable/design.json`. | Refresco con `/impeccable document`: el texto seguía hablando de una esquina de 12px ya retirada. |
| 2026-12-15 | Extracción: token `--shadow-overlay` (26 usos migrados), Índigo escrito a mano pasa a tokens del tema en 6 pantallas privadas, y componente `<Button>` + `buttonClass()` como única fuente del botón. | `/impeccable extract`: la sombra y el botón estaban copiados a mano con variantes (6 hovers, 3 radios) y el Índigo fijo ignoraba el tema personal. |
| 2026-12-15 | Plata cambia su `action-primary` de `#555B6E` (igual al texto secundario) a grafito `#2B2F3A`; ningún tema puede repetir ese gris en el botón principal. | `/impeccable critique` (F13): con Plata, «Nuevo deal» y «Guardar cambios» parecían deshabilitados. |
| 2026-12-16 | Temas: se documentan los 18 que existen (antes decía 10) y su versión oscura calculada. Se retiran la sombra profunda de «Nuevo correo» y el cristal de la barra inferior móvil (excepción del 2026-11-08). El pipeline en móvil abre en lista por etapa. Barra móvil por defecto: Citas, Contenido y Correo. | `/impeccable critique` (F40, F45, F22, F29): el documento no coincidía con el código y las dos superficies se saltaban la regla «plano por defecto». Decisiones del dueño. |
| 2026-12-16 | Pestañas de sección del menú lateral: vuelven a ser solo iconos; el nombre completo aparece en una etiqueta flotante (Obsidiana, 12px) debajo del icono al pasar el cursor o al enfocar con el teclado, y en el riel contraído a la derecha. Se retiran los nombres cortos bajo los iconos del 2026-12-15. | Petición de la dueña: prefiere solo iconos, con el nombre al pasar el cursor. |
| 2026-12-16 | Encabezado de página en móvil de una sola fila: subtítulo oculto salvo en pantallas con datos clave, y botón principal corto (`<ShortLabel>`). | Petición de la dueña: encabezado minimalista y entendible; repetía título y número y el subtítulo ocupaba dos líneas. |
| 2026-12-16 | Los campos de formulario conservan su contorno (`border-subtle`) con tema personal; la regla que vuelve transparentes los contornos neutros ya no aplica a `input`, `select` y `textarea`. | Los campos blancos sobre tarjeta blanca no se veían (cotización nueva y demás formularios). |
| 2026-12-16 | Cotización nueva en dos columnas (contenido y resumen fijo) y con lo opcional plegado. | Petición de la dueña: menos scroll. |
| 2026-12-16 | Listas desplegables con flecha propia y 40px de relleno a la derecha; botón de volver como círculo con borde; el editor de cotizaciones oculta la barra de navegación móvil. | Petición de la dueña: la flecha se veía pegada y el volver no se distinguía. |
| 2026-12-16 | Con «Esquinas: Redondo» los botones pasan a píldora (999px) y los de solo icono a círculo; campos, tarjetas, filas de menú y tarjetas de opción conservan su radio. Nueva variable `--radius-button`. | Petición de la dueña: con el ajuste redondo, los botones también deben verse redondos. |
| 2026-12-16 | Constructor de formularios: campos plegables (uno abierto), selector Campos/Vista previa en móvil y pie propio con Guardar (sin barra de navegación). Crear formulario abre el constructor al terminar. | Petición de la dueña: mejorar crear formulario, /forms y /forms/:id. |
| 2026-12-16 | Ordenar y filtrar forman un control segmentado con contorno, a la altura del botón principal; en el móvil, solo iconos con un punto si hay algo activo. | Petición de la dueña: los dos botones sueltos del encabezado se veían feos. |
| 2026-12-16 | Las acciones secundarias del encabezado se unen al control segmentado de ordenar y filtrar (un grupo por tramo de tamaño); las filas de /forms en escritorio llevan el dato de registrados y sus acciones en una pieza. | Petición de la dueña: aplicar el control agrupado en otras zonas y mejorar la fila de formularios en escritorio. |
| 2026-12-16 | Sidebar expandida: riel de modos con nombre (80px) + lista del modo + Recientes; 288px de ancho. Menú «Más»: buscador y filas con nombre completo en dos columnas. | Petición de la dueña (propuestas S1 + M1). |
| 2026-12-16 | Foco de campos de texto, selects y textareas: sin contorno ni anillo azul; el borde se oscurece a gris (text-secondary-strong). Botones y enlaces conservan su contorno de teclado. | Petición de la dueña: quitar el foco azul de los inputs. |
| 2026-12-16 | Se revierte el riel de modos con nombres del sidebar de escritorio (vuelve a iconos arriba, 240px). El menú «Más» con buscador se queda. | A la dueña no le gustó en PC. |
| 2026-12-16 | Sidebar inteligente: pestaña activa en píldora con nombre, «Nuevo» según pantalla/modo con menú, máx. 2 avisos en la lista y bloque «Hoy» con una sugerencia a la vez; 256px. | Petición de la dueña (I1 + I3 + I4 + I5 + I9), sin saturar y con animaciones. |
| 2026-12-16 | Pestañas de modo del sidebar: solo icono, con la forma de las filas de la lista (36px, esquina de control, fondo nav-active). Sustituye a la píldora con nombre. | Petición de la dueña. |
| 2026-12-16 | Sidebar B3: buscador arriba con fondo del sidebar; modos solo icono en una franja gris con ficha blanca en el activo; marca + cuenta en una tarjeta abajo cuyo menú trae marcas, Ajustes, perfil y salir. Sin bloque «Hoy». | Elegida por la dueña entre las propuestas a tamaño real. |
| 2026-12-25 | Un solo alto de control: 40px en escritorio y 44px en móvil, también en iconos y campos. | Petición de la dueña: había botones con distinto alto en la misma fila. |
