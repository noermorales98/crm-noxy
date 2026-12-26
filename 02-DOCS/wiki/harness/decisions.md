# Harness decisions

- Accepted plan `e57714e49dddf7d764361473511fa68555c5cd4e76708998a3d9b8d33d839f03`.
- Project kind: software.
- SDD: selected.

## 2026-11-06 — Constitution v1.0.0 (ratificada)

- Commits: gitmoji + Conventional Commits en español (opciones: gitmoji / frases en español sin prefijo). Por qué: log escaneable y versionado semántico; el guard de rsc ya lo impone.
- Barra de tests: sin fallos nuevos sobre la línea base (75 tests, 4 fallos conocidos en noxy-brand-contract) (opciones: sin fallos nuevos / todo en verde primero). Se añade `npm test`.
- Tipos y lint: trinquete sobre la línea base (tsc 66 errores, eslint 572), porque exigir cero bloquearía todo cambio.
- Revisión humana obligatoria: auth/permisos y `app/api/public/**`. No se crea `.rsc/sello-config.json` porque activaría el sello completo; pendiente de decisión.

## 2026-12-15/16 — Decisiones de la crítica de Impeccable

- Glosario: «deal» en toda la interfaz (opciones: deal / trato / lead). «Lead» solo queda para el sentido de marketing y para el nombre de la etapa.
- Tema Plata: botón principal grafito `#2B2F3A`; ningún tema repite el gris secundario en el botón principal (lo protege `crm-themes.test.ts`).
- Barra móvil por defecto: Citas, Contenido y Correo (opciones: Citas/Contenido/Correo / Contactos/Pipeline/Tareas). Cada persona puede cambiarla.
- Papelera: «Eliminar» va en un menú «⋯» por fila (opciones: menú «⋯» / papelera al pasar el ratón). Siempre con confirmación.
- Asistente: el selector de modelo vive en Ajustes del asistente › Modelo; 3 sugerencias en vez de 6.
- Menú lateral: nombre corto bajo cada icono (Trabajo · Ventas · Correo · Docs · IA), porque los nombres completos no caben a 12px.
- Pipeline en móvil: lista por etapa por defecto, con el tablero a un toque (opciones: lista / solo tablero).
- Temas: se documentan los 18 que existen (opciones: documentar / recortar a 10).
- Sombra y cristal: se quitan la sombra profunda de «Nuevo correo» y el cristal de la barra inferior (opciones: mantener como excepción / quitar). Revierte la excepción del 2026-11-08.

## 2026-12-24 — Correo

- Contador del sidebar: correos sin leer de Entrada (opciones: correos sin leer / avisos sin leer). Los avisos siguen en la campana.
- Redactar: texto normal y la cita aparte (opciones: texto con cita aparte / editor con formato / HTML a la vista). El HTML pegado se respeta.
- Carpeta y correo abierto en la dirección (opciones: dirección / estado interno), para que Atrás y los avisos lleven al correo.
- Imágenes remotas bloqueadas solo en Spam (opciones: solo Spam / siempre / nunca).
- Autoguardado en Borradores en vez del botón «Guardar borrador» (opciones: guardar solo / botón).
- Responder se escribe debajo del correo (opciones: debajo / ventana encima).
- La barra lateral y los controles compactos cambian los dos en 1024 px.
- Conversación calculada por asunto y persona al abrir (opciones: calcular / guardar hilos en la base), para no migrar datos.
- Tras archivar o borrar se abre el siguiente correo en escritorio (opciones: siguiente / volver a la lista). En móvil, a la lista.

## 2026-12-25 — Docs

- «Lista» es una marca interna y «Compartida» dice si hay enlace (opciones: dos señales / una sola palabra «Publicada»).
- Guardar compara una huella del texto, no la fecha (la fecha también cambia al ordenar o enviar a Notion). Sin migrar la base.
- Borrar espera 7 segundos con «Deshacer» (opciones: esperar / papelera en la base).
- Lo de dentro de una carpeta borrada pasa al inicio de Docs; nunca se borra con ella.
- Vista dividida en escritorio en vez de un editor visual nuevo (opciones: dividida / editor visual).
- Una sugerencia dudosa no se aplica: se marca como perdida (opciones: marcarla / buscar otra frase igual).
- Cambiar o quitar desde una pestaña desactualizada se rechaza y pide recargar. Una nota sí se guarda, sin sitio.
- Lo que escribe el cliente es texto normal: un asterisco se ve, no pone cursiva.
- Mover algo a una carpeta compartida pregunta antes; si no se puede comprobar, no se mueve.
- El aviso de nota nueva reutiliza el tipo `NEW_FORM_LEAD` (opciones: reutilizar / tipo nuevo con migración).

## 2026-12-25 — Asistente

- El modelo solo nombra la serie de un gráfico; los números los calcula el servidor (opciones: así / que el modelo escriba los números).
- El asistente responde con los permisos de hoy de cada persona, también en las programaciones. Sin permiso «Asistente», no se ejecutan.
- La entrada empieza por la caja de texto y cuatro peticiones; el equipo queda debajo (opciones: caja primero / elegir agente primero).
- En el chat de un agente solo salen sus plantillas, porque los demás datos no los ve.
- Fijar chats sigue guardado en el navegador (opciones: navegador / base), para no migrar datos.
- Un reintento que falla no borra la respuesta anterior.
- Los gráficos de una plantilla los pone el CRM y van antes que el texto (opciones: así / pedírselos al modelo, que a veces no los escribía).
- La espera solo dice lo que la pantalla sabe: avisa a los 15 s y sugiere otro modelo a los 40 s (opciones: así / frases que rotan).
- Las tarjetas que actúan solas (tarea, borrador) solo corren en una respuesta recién escrita; nunca al recargar ni al reintentar.
- El aviso de un fallo viaja aparte del texto (señales `E` y `Z`) y nunca se guarda como respuesta.

## 2026-12-25 — Buscador

- Una sola caja para buscar, abrir, crear y preguntar (opciones: una caja / pestañas «Buscar» y «Hacer»).
- El aviso llega a todo el equipo, porque la campana es compartida (opciones: todo el equipo / por persona, con cambio en la base).
- Ningún envío sale con un Intro: el correo se abre en su redactor y el aviso se revisa antes.
- La Bóveda no se busca: solo se puede ir a su pantalla.
- En el teléfono el campo de búsqueda va abajo (opciones: abajo / arriba).

## 2026-12-25 — Ventanas de crear

- Deal, correo y proyecto se crean encima de la pantalla actual (opciones: ventana / ir a su pantalla).
- Un solo redactor de correo para Correo y para la ventana (opciones: uno solo / una versión corta aparte).
- En «Nueva entrega», elegir un cliente rellena su empresa y su contacto, sin pisar lo elegido a mano.

## 2026-12-26 — Asistente y barra lateral

- Un solo control «Buscar o preguntar», con el asistente como primera opción (opciones: unirlos / «Asistente» como fila de la lista / aligerar los dos). Sustituye al acceso fijo «Asistente» del mismo día: los dos juntos saturaban.
- Lo escrito que es claramente una pregunta pone al asistente primero; si no, va el último y no se elige solo.
- Icono del asistente: la carita, como la que flota (antes, un globo con un chip).
- Un solo buscador, que también encuentra los chats (opciones: uno / lupa propia en el asistente).
- Los nombres de los chats nuevos salen de reglas, sin IA; los antiguos no se tocan.
- Modo oscuro: el calendario de contenido lo sigue dentro del CRM; el calendario público se queda en claro.
- Volver al menú desde los chats: fila gris «‹ Menú de Contenido» (opciones: fila discreta / solo quitar el recuadro / recuadro suave).
