---
author: Noeli
branch: main
status: in-progress
---

# Arreglos de la crítica Impeccable del CRM (20/40)

## Intent
Resolver los 46 hallazgos de la crítica del 2026-12-15 (`.impeccable/critique/2026-12-15T22-30-45Z__app.md`), empezando por los fallos silenciosos, y garantizar que ningún tema deje el botón principal con aspecto de deshabilitado. Decidido en la sesión: orden «fallos silenciosos primero», alcance «todo», tema «garantizar contraste».

## Scope
Por tandas. Fuera: las plantillas de correo HTML del API y los mocks de la landing (falsos positivos del detector).

## Checklist
### Tanda 1: fallos silenciosos (`/impeccable harden`)
- [x] F3 Detalle del deal: `patchDeal` devuelve si el servidor aceptó; si no, aviso de error y la pantalla no cambia. Aplica a título, valor, etapa, contacto, archivar, notas, agendamiento, actividades, propuestas, eliminar e icono.
- [x] F3 Archivar: ya no invierte dos veces el estado (antes quedaba al revés en pantalla).
- [x] F2 Cancelar cita: diálogo con nombre y fecha, `aria-label`, visible en táctil y con teclado; desvincular usa el diálogo de la app en vez de `confirm()` del navegador.
- [x] F1 Saludo de Inicio: datos propios siempre cargados (todas las tareas abiertas y contenido atrasado), sin depender de los widgets ni del límite de 5.
- [x] F17 Tareas: completar ofrece «Deshacer» y revierte si el servidor falla.
- [x] F27 Empresas: cargar o guardar el correo de envío y guardar la empresa avisan si fallan.
- [x] F28 (título cortado en móvil): corregido en `pipeline-movil.md`.
- [x] Pipeline: mover un deal que el servidor rechaza avisa además de volver a su sitio.

### Tanda 2: correo (`/impeccable adapt` + `harden`)
- [x] F5 «Nuevo correo» es un diálogo (`role="dialog"`, `aria-modal`, foco atrapado, Escape) con `<label htmlFor>` en Cuenta, Para, CC, Asunto y Mensaje.
- [x] F6 Cerrar o Cancelar con algo escrito pregunta «¿Descartar este correo?» (Escape = seguir escribiendo).
- [x] F7 Móvil y tableta: «Redactar» y «Carpeta» en la cabecera (`compactOnly`, nueva opción de `HeaderAction`).
- [x] F41 Buscador en la bandeja (remitente, destinatario, asunto; sin acentos).
- [x] F44 Con una sola cuenta de envío queda elegida; sin «(HTML soportado)».
- [x] F46 Colores fijos del redactor (azules, lila, #9ca3af) pasan a tokens.
### Tanda 3: páginas públicas y texto pequeño (`clarify` + `typeset`)
- [x] F8 `/book` ya no enseña el título interno del lead. F9 logo real (isotipo). F10 descripción hasta 3 líneas. F11 instrucción una sola vez.
- [x] `/book` en PC: tarjeta centrada también en vertical y más grande (hasta 1152px en 1440), relleno, títulos y días del calendario mayores; flechas del mes a 44px con `aria-label`. Comprobado: 1440×900 queda a 145/185px arriba/abajo con días de 65px y texto de 16px; 375px sin desbordamiento.
- [x] `/book` horarios: la lista ya no se corta a 288px; en PC ocupa la altura del calendario (de 254 a 630px, igual que el calendario), con hueco fijo para la barra y bordes sin recortar; botones de 44px con anillo de foco. En móvil, tope de 320px y sin desbordamiento.
- [x] F12 Cotización pública y formulario: etiquetas de 12px sin mayúsculas espaciadas y gris con contraste (gray-600).
- [x] 74 textos de 8–11px fuera de la landing pasan a 12px (`text-xs`); se quitan sus mayúsculas espaciadas.
### Tanda 4: contraste de temas (`colorize`)
- [x] F13 Plata: botón principal grafito `#2B2F3A`; prueba nueva para todos los temas; DESIGN.md actualizado.
### Tanda 5 y 6: búsqueda, orden, formatos y pulido
- [x] F15 Buscador en Contactos. F16 Tareas por fecha límite por defecto (nueva opción «Fecha límite»).
- [x] F30 Fechas: tareas en `es-MX` con mes corto (antes «20/11/2026» y formato de EE. UU.); «Martes, 15 De Diciembre» → solo primera letra en mayúscula.
- [x] F32 Plurales del pipeline («1 vencido», «1 necesita atención», «1 deal activo»).
- [x] F19 Valor y moneda del deal a 44px en táctil. F24 sin «Ctrl+Enter» en el placeholder (queda en el tooltip y `aria-keyshortcuts`). Borrar actividad/propuesta visible en táctil y con teclado.
- [x] F26 «Ocultar/Mostrar contactos» con nombre completo; F27 «SMTP» → «correo de envío» en el subtítulo.
- [x] F33 Sin bloque vacío de pestañas fuera de «Personalizar». F34 «Google Calendar: próximos eventos». F37 «Por cerrar» → «Falta registrar resultado» en tono neutro.
### Tanda 7: lo que no pedía decisión
- [x] F23 Tarjeta del kanban: precarga al pasar el puntero o enfocar, «Abriendo…» al instante, ⌘/Ctrl-clic y clic central abren otra pestaña.
- [x] F21 KPIs del pipeline: las cifras no se recortan (la tarjeta crece a su contenido; la franja se desplaza si no cabe).
- [x] F25 Empresas: la columna «SMTP» pasa a una acción de fila «Correo de envío» (punto verde si está configurado); la tabla cabe a 1280px.
- [x] F31 Tareas de Recordatorios: la frase de sincronización se muestra como etiqueta «Recordatorios».
- [x] F35 Docs: «Total» → «Páginas» y la lista se llama «Páginas y carpetas».
- [x] F42 Correo: el elemento «Correo» ya no se marca activo cuando una carpeta lo está.
- [x] F43 /contenido en móvil: «Hoy» y «Atrasadas» antes de las cifras.
### Tanda 8: glosario (F14, decisión: «deal»)
- [x] La ficha del pipeline se llama «deal» en toda la interfaz: detalle, cotizaciones, citas, contacto, cliente, enlazar deal, icono, errores de la API («Deal no encontrado») y «Historial de deals» (navegación, buscador, vista previa de la landing).
- [x] Los widgets que contaban contactos con el nombre «Leads» pasan a «Contactos registrados», «Contactos nuevos (mes)» y «Últimos contactos».
- [x] Se conserva «lead» en su sentido de marketing (formularios, videos, avisos de «Nuevo lead»), la etapa «Lead», la base de leads de Notion y las palabras clave del buscador. Glosario en PRODUCT.md.

## Evidence
- Tanda 1: `npm test` 1429 pasan (nueva: el contenido atrasado gana a «al día»). `tsc` sin errores en código de app. Inicio a las 2026-12-15 muestra «Tienes 1 tarea vencida que atender primero.» (antes «Estás al día»). Detalle del deal carga sin errores de consola. No se probó el fallo real del servidor (requiere cortar la red); el botón de cancelar cita no se vio porque el deal de prueba no tiene citas próximas.

- Tandas 2–6: `npm test` 1430 pasan; `tsc` sin errores en código de app; ESLint sin errores nuevos (los que salen ya existían en esos archivos).
- Navegador a 375px (2026-12-15):
  - /emails: «Redactar» 44×44 y «Carpeta: Entrada» en la cabecera; el diálogo abre con el foco en «Cuenta», cuenta única ya elegida, 5 etiquetas enlazadas; Escape vacío cierra; con asunto escrito pregunta «¿Descartar este correo?», «Seguir escribiendo» conserva el texto y «Descartar» cierra; el buscador muestra «Ningún correo coincide»; sin desbordamiento.
  - /contacts: «tellez» encuentra «Antonia Téllez» (18 → 2 enlaces); sin desbordamiento.
  - /tasks: orden por fecha límite (vencida 14-dic, luego 16-dic, 22-dic, sin fecha al final).
  - /pipeline con Plata: «Nuevo deal» en rgb(43,47,58); «7 deals en proceso · 1 necesita atención».
  - /book: sin título interno del lead, isotipo cargado, instrucción una sola vez.
- Arreglo extra al comprobar: la descripción de las tareas creadas al agendar decía «Fecha: 12/14/2026, 7:00:00 PM» (formato de EE. UU., zona del servidor). Ahora usa `es-MX` y la zona de la cita, igual que el aviso de WhatsApp. Solo afecta a tareas nuevas.
- Tanda 7 (2026-12-15, navegador): /companies a 1280px sin desplazamiento horizontal (tabla 990 = contenedor 990), 5 botones de correo de envío y 1 configurado; /pipeline «$81,000» entero y sin desplazamiento; «Abriendo…» a 150 ms y el detalle carga ~2,9 s en desarrollo; /emails solo «Bandeja de entrada» con `aria-current`; /tasks sin la frase completa, 3 etiquetas; /kb «Páginas y carpetas 27»; /contenido a 375px «Hoy» a 169px y las cifras a 591px. `npm test` 1430 pasan (se ajustó la forma de escribir una condición para que la prueba de contrato del sidebar siga encontrando su ancla).
- Tanda 8: `npm test` 1430 pasan (2 pruebas de navegación actualizadas a «Historial de deals»). En el navegador, el detalle del deal no muestra «lead» salvo «Mover a Lead» (nombre de etapa); etiquetas «Etapa del deal», «Propiedades del deal»; el menú lateral dice «Historial de deals».

## Límites
- No se cambia (lo fija una prueba de contrato o es decisión de producto): sombra profunda de «Nuevo correo» y barra inferior de cristal (F45), secciones por defecto de la barra inferior (F29), texto del asistente (F4).
- Sin hacer, por tamaño o porque piden decisión: F22 pipeline móvil como lista, F36 papelera por fila, F38 asistente (modelo y chips), F39 pestañas del menú lateral, F40 selector de temas.
- `ToastContext.addToast` acepta ahora una acción opcional (`{ label, onClick }`).

## Next
Decidir los puntos de «Límites» que piden decisión.
