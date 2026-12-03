---
type: spec
title: Social Hub, fase 1 — cuentas de Instagram y Facebook, medios con tope y publicar una imagen
description: QUÉ y POR QUÉ de la fase 1 del Social Hub — conectar Instagram y Facebook por cliente, subir medios con límite y borrado automático, páginas legales y publicar una imagen ahora.
tags: [sdd, spec, social-hub, contenido]
timestamp: 2026-12-02T00:00:00Z
topic: sdd
slug: social-hub-fase-1
status: clarified
branch: main
---

# Spec — Social Hub, fase 1

> Slug: `social-hub-fase-1` · Status: clarified (aprobado 2026-12-02 punto por punto; aclaraciones incorporadas el mismo día) · Created: 2026-12-02
> Inherits: [constitution](../constitution.md)
> Origen: encargo completo del Social Hub (6 fases). Este spec cubre **solo la fase 1**; cada fase siguiente tendrá su propio spec.

## Problem & why
El CRM planea el contenido de cada cliente (calendario, recordatorios, enlace público) pero la publicación se hace a mano, red por red, y no hay métricas. El equipo de la agencia quiere crear una publicación una vez y publicarla en las redes del cliente desde el CRM, sin pagar una herramienta externa. La fase 1 deja lista la base que todo lo demás necesita: cuentas conectadas, un lugar seguro y acotado para los archivos, las páginas legales que las plataformas exigen para aprobar la app, y una primera publicación real.

**Objeción planteada y anulada:** construir seis integraciones propias es mucho trabajo y depende de aprobaciones de las plataformas (Meta, TikTok, LinkedIn, Google) que tardan semanas; Metricool o Buffer lo resuelven pagando. La dueña decidió construirlo igual, con costo objetivo $0. La fase 1 solo funciona con cuentas del equipo o con testers de la app de Meta hasta que Meta apruebe la revisión.

## Cost of not building it
Cada publicación de cada cliente se sube a mano a cada red: copiar caption, subir el archivo, repetir por cuenta, sin registro en el CRM de qué se publicó ni dónde. Sin las páginas legales no se puede enviar la app a revisión de Meta, así que todo lo demás del módulo (más redes, cuentas de clientes) queda bloqueado por semanas. Es tiempo de operación semanal y un cuello de botella para crecer a más clientes.

## The cheapest alternative
Pagar un plan de Metricool o Buffer y conectar ahí las cuentas. Resuelve publicar y medir sin construir nada, pero cuesta mensualidad por marca, no se integra con el calendario, los clientes de contenido ni los recordatorios del CRM, y los datos viven fuera. Se descarta porque el objetivo es $0 y que todo esté en el CRM.

## Goals
- Conectar las cuentas de Instagram y Facebook de un cliente de contenido, con autorización explícita en cada red.
- Subir imágenes de forma que nunca se supere el espacio acordado, con avisos a tiempo.
- Que los archivos subidos no se acumulen: se borran solos cuando ya no hacen falta.
- Publicar una imagen ahora, a la vez, en las cuentas elegidas, y ver el resultado por cuenta con su enlace.
- Tener publicadas las páginas legales y los avisos de eliminación de datos que Meta exige para revisar la app.

## Non-goals / out of scope
- Carrusel, Reels, Stories, video, y cualquier formato que no sea una imagen: fase 2.
- El reintento automático por el reloj externo y el vínculo con el calendario de contenido: fase 2. (Programar fecha y hora y el calendario de publicadas y programadas pasaron a la fase 1: ver Revisions del 2026-12-03.)
- Analíticas, dashboard, KPIs, mapa de calor, CSV y PDF: fases 3 y 6.
- LinkedIn, Threads, YouTube, TikTok y X: fases 4 y 5 (X, solo un adaptador apagado).
- Vincular la publicación con una pieza del calendario de contenido: fase 2 (ahí nace el composer completo).
- Que los clientes inicien sesión o vean este módulo. Es solo para el equipo.
- Renovación automática de tokens, alerta de «reconectar» en el dashboard y job diario de reconciliación del bucket: fase 2 (con el reloj externo). En la fase 1, si un token vence, la cuenta se marca para reconectar al intentar usarla.
- Reportes mensuales por cliente.
- Cualquier cambio al límite de conexiones de la base para toda la app.

## Users & context
El equipo de la agencia (el único que entra al CRM; los clientes solo reciben el enlace público de su calendario). Gestionan varios clientes de contenido y publican en las cuentas de Instagram y Facebook de cada uno. La app de Meta empieza en modo desarrollo: solo se puede conectar y publicar en cuentas con rol en la app (la del equipo y testers) hasta que Meta apruebe la revisión.

## What the user can do
Cualquier miembro del equipo con acceso al área de contenido puede:
- Conectar una cuenta de Instagram o de Facebook (página) de un cliente de contenido.
- Subir una imagen y publicarla ahora en una o varias de las cuentas conectadas de ese cliente, con un texto base y un texto distinto por cuenta si quiere.
- Ver el estado de cada cuenta destino (publicada o fallida), el enlace de la publicación y el error legible si falló, y reintentar solo la cuenta que falló.
- Ver cuánto espacio de medios se usa y qué publicaciones aún retienen archivos.

Solo los administradores pueden desconectar una cuenta y borrar sus datos («Desconectar y borrar datos»); el resto del equipo no ve esa acción.

Cualquier persona, sin iniciar sesión, puede leer las páginas legales y consultar el estado de una solicitud de eliminación con su código. Nadie fuera del equipo puede ver ni usar cuentas, publicaciones ni archivos.

## What result they get
- Una sección «Social Hub» dentro de Contenido e IA, con las cuentas por cliente, el espacio usado y la composición de una publicación. *Referencia visual: boceto por aprobar al inicio del plan (la persona dueña lo aprueba antes de construir la interfaz).*
- Tras «Publicar ahora», la imagen aparece en la cuenta de Instagram y en la página de Facebook elegidas, y el CRM muestra el enlace de cada una.
- Tres páginas públicas en español con texto base y fecha de última actualización: `/privacidad`, `/terminos` y `/eliminacion-de-datos`, enlazadas desde el pie del sitio.
- Cuando Meta notifica una eliminación de datos, recibe un código y un enlace que muestra el estado de esa solicitud.

## What it must respect
- Dominio fijo: `https://www.noxthy.co` para las devoluciones de OAuth y los avisos de Meta (decisión de la dueña, 2026-12-02).
- Los clientes de contenido no son usuarios del CRM; solo reciben el enlace público de su calendario, que no cambia (spec previo `mcp-contenido-clientes`).
- Constitución: todo acceso a datos pasa por el cliente único de la base; ningún secreto se commitea; todo input externo se valida; las rutas públicas solo devuelven lo necesario; cambios en autenticación, permisos o rutas públicas exigen revisión de una persona (reglas 17–20).
- Los tokens de las redes se guardan cifrados y nunca llegan al navegador ni al MCP.
- Costo objetivo $0: el almacenamiento gratuito es de 10 GB duros y el tope operativo de este módulo es 8 GB.
- Las migraciones de base se presentan como SQL y no se aplican sin el OK de la dueña (patrón del repo: `prisma/sql/*.up.sql` y `.down.sql`).
- Los avisos por correo usan el envío de correo que el CRM ya tiene; no se agrega otro proveedor. El correo de contacto, para los avisos de espacio y las páginas legales, es `info@noxy.digital` (decisión de la dueña, 2026-12-02).
- La autorización con cada red usa solo los permisos mínimos de Meta listados en el encargo.
- Lo ya existente del calendario de contenido, sus recordatorios y el enlace público no cambia.

## How it proves it
- Pruebas automáticas de la lógica sin red: cálculo del espacio y bloqueo por tope, umbrales de aviso sin repetición, regla de cuándo se borran los archivos, validación de la firma de los avisos de Meta, el cifrado de tokens y el adaptador de Instagram/Facebook con respuestas simuladas.
- Una prueba de punta a punta, manual y registrada, en una cuenta de Instagram y una página de Facebook de prueba con rol en la app: publicar una imagen y comprobar que aparece en ambas.
- Evidencia que queda en el archivo de verificación: salida de las pruebas, capturas de las dos publicaciones y de la barra de espacio, el estado de la imagen en el bucket antes y después de publicar, y la respuesta de los avisos de Meta a una solicitud firmada de ejemplo.
- Las páginas legales se comprueban abriéndolas sin sesión.

## Behaviour
- **Main path:** el equipo conecta una cuenta → sube una imagen (se valida formato, peso y espacio libre antes de subir) → escribe el texto base y, si quiere, uno por cuenta → elige cuentas → «Publicar ahora» → cada cuenta publica por separado → el CRM muestra publicada o fallida por cuenta, con enlace → cuando todas las cuentas de esa publicación terminan, el archivo se borra del almacenamiento y la publicación conserva su enlace.
- **Reglas de espacio:** el uso es la suma del peso de los archivos que aún existen. Si el uso más el archivo nuevo superaría 8 GB, la subida se bloquea y se muestra el espacio libre y qué publicaciones aún retienen archivos. Al llegar al 70 %, 85 % y 95 % el CRM crea una notificación y manda un correo al contacto configurado; un solo aviso por umbral, sin repetirse.
- **Borrado:** se borra el archivo cuando todas las cuentas de la publicación quedaron publicadas, o fallaron de forma definitiva. No se borra mientras haya cuentas que pueden reintentar. Si la publicación se prepara pero se descarta antes de publicarse, también se borra (en la fase 1 no existen borradores guardados ni programadas). El enlace y el estado permanecen; solo se pierde el archivo.
- **Independencia entre redes:** si una cuenta falla, las demás siguen; la publicación queda «parcial» y se puede reintentar solo la que falló. Un reintento de una publicación cuyo archivo ya se borró pide volver a subirlo.
- **Respaldo del bucket:** queda documentado cómo crear en el proveedor de almacenamiento una regla que elimine cualquier objeto a los 7 días.
- **Tokens vencidos:** al intentar usar una cuenta cuyo acceso expiró o fue revocado, la cuenta pasa a «reconectar» y se avisa; no se publica.
- **Reglas de imagen (verificadas contra la documentación de Meta el 2026-12-02):** Instagram acepta solo JPEG, hasta 8 MB, con proporción entre 4:5 y 1,91:1 y ancho mínimo de 320 px. Facebook acepta imágenes de menos de 10 MB (JPEG o PNG). Si entre las cuentas elegidas hay una de Instagram, el límite efectivo es JPEG de hasta 8 MB; si solo hay páginas de Facebook se admite también PNG hasta 10 MB.
- **Limpieza de subidas abandonadas:** una imagen subida que no llegó a publicarse y tiene más de 24 horas se borra y deja de contar en el espacio. Ocurre sola cada vez que alguien abre Social Hub o sube un archivo, sin depender de un reloj. No toca archivos de publicaciones con cuentas pendientes de reintento.
- **Edge cases:** imagen demasiado pesada, de proporción fuera de rango o con formato no admitido por la red elegida → se rechaza antes de subir con el motivo y qué cambiar; subida abandonada → se limpia a las 24 horas con la limpieza perezosa (la regla de 7 días del proveedor queda como respaldo); dos clics seguidos en «Publicar ahora» no publican dos veces en la misma cuenta; la cuenta publicó pero la respuesta se perdió → no se republica sin que la persona lo pida.
- **Error paths:** el motivo del fallo se muestra en lenguaje claro y nunca incluye tokens ni datos de otra cuenta; una autorización cancelada en la red vuelve al CRM sin crear la cuenta; una firma inválida en los avisos de Meta se rechaza sin borrar nada.
- **Datos y eliminación:** «Desconectar y borrar datos» quita tokens, métricas, publicaciones y archivos de esa cuenta. Meta puede pedir la eliminación o avisar que el usuario revocó el acceso: lo primero borra sus datos y devuelve código y enlace de estado; lo segundo marca las cuentas como desconectadas.
- **Borrar un cliente de contenido:** antes de borrarlo se eliminan del almacenamiento todos los archivos de sus cuentas y publicaciones, y el espacio usado baja; el borrado del cliente no deja archivos huérfanos. Aplica igual si se borra desde la pantalla o desde el asistente (MCP).
- **Registro de auditoría:** el CRM deja constancia, sin tokens ni contenido de las publicaciones, de cada desconexión de cuenta, cada solicitud de eliminación o desautorización de Meta, cada borrado de cliente que purgó archivos y cada envío cuyo resultado quedó incierto. Sirve de evidencia ante una solicitud de eliminación de datos.
- **Páginas legales:** contienen lo indicado en el encargo (datos que se recopilan, uso, redes integradas y declaración de Uso Limitado de Google, no venta de datos, borrado automático de archivos, seguridad, retención y revocación, derechos ARCO de la LFPDPPP, menores de 18, cambios y contacto; términos de servicio; pasos y plazo máximo de 30 días para eliminar datos), con aviso de que son un texto base y conviene revisión legal. Responsable: Noxy Digital Studio, Cancún, Quintana Roo; contacto por `info@noxy.digital` y WhatsApp +52 998 172 5547.

## Acceptance criteria
- Given una persona sin sesión, When abre `/privacidad`, `/terminos` y `/eliminacion-de-datos`, Then ve cada página en español con su fecha de última actualización y el pie del sitio enlaza a las tres.
- Given la página de privacidad, When se lee, Then contiene la declaración de Uso Limitado de Google, los derechos ARCO y la forma de revocar acceso en cada red.
- Given un miembro del equipo y un cliente de contenido, When conecta una cuenta de Instagram y una página de Facebook con rol en la app de Meta, Then ambas aparecen como conectadas bajo ese cliente y ninguna respuesta del CRM contiene los tokens.
- Given que el usuario cancela la autorización en Meta, When vuelve al CRM, Then no se crea ninguna cuenta y ve un mensaje claro.
- Given un miembro del equipo que no es administrador, When abre una cuenta conectada, Then no ve «Desconectar y borrar datos» y la acción se rechaza si la pide por otra vía.
- Given un administrador, When pulsa «Desconectar y borrar datos» en una cuenta, Then se borran sus tokens, publicaciones y archivos y la cuenta deja de aparecer.
- Given una imagen PNG o de proporción 9:16, When se elige una cuenta de Instagram, Then se rechaza antes de subir con el motivo («Instagram solo acepta JPEG» o «proporción fuera de 4:5 a 1,91:1») y nada se almacena.
- Given una cuenta conectada, When el equipo sube una imagen válida y pulsa «Publicar ahora» en Instagram y Facebook, Then ambas publicaciones aparecen en las redes y el CRM muestra «publicada» con el enlace de cada una.
- Given una publicación donde Instagram tiene éxito y Facebook falla, When termina, Then queda «parcial», Instagram conserva su enlace, Facebook muestra su error, y el archivo NO se borra mientras Facebook pueda reintentar.
- Given esa publicación parcial, When se reintenta solo Facebook y funciona, Then la publicación queda completa y el archivo se borra.
- Given una publicación con todas las cuentas publicadas, When termina, Then el archivo ya no existe en el almacenamiento, el espacio usado baja en su peso y el enlace y el estado siguen visibles.
- Given una imagen subida hace más de 24 horas que nunca se publicó, When alguien abre Social Hub o sube otro archivo, Then esa imagen se borra y el espacio usado baja en su peso; y una imagen de una publicación con una cuenta pendiente de reintento NO se borra.
- Given 7,95 GB usados, When se intenta subir un archivo que supera los 8 GB en total, Then la subida se bloquea y se muestra el espacio libre y las publicaciones que retienen archivos.
- Given que el uso cruza el 70 %, When ocurre, Then se crea una notificación y se envía un correo; When el uso sigue por encima del 70 % y baja o sube sin cruzar otro umbral, Then no se vuelve a avisar; When cruza el 85 % y luego el 95 %, Then hay un aviso por cada umbral.
- Given una publicación preparada (imagen subida, sin publicar), When se descarta, Then su archivo se borra y el espacio usado baja.
- Given una solicitud de eliminación de datos firmada por Meta, When llega, Then los datos de ese usuario se borran y la respuesta incluye un código y un enlace a `/eliminacion-de-datos?code=…` que muestra el estado.
- Given una solicitud de Meta con firma inválida, When llega, Then se rechaza y no se borra nada.
- Given un aviso de desautorización firmado, When llega, Then las cuentas de ese usuario quedan «desconectadas».
- Given una cuenta cuyo acceso fue revocado, When se intenta publicar, Then no se publica y la cuenta queda marcada para reconectar.
- Given un cliente de contenido con cuentas y archivos en el almacenamiento, When se borra (desde la pantalla o por MCP), Then sus archivos desaparecen del almacenamiento, el espacio usado baja en su peso y queda un registro de auditoría.
- Given una desconexión de cuenta, una eliminación o desautorización de Meta, o un envío de resultado incierto, When ocurre, Then queda un registro de auditoría con fecha, evento y detalle sin tokens.
- Given un visitante o un usuario sin acceso a contenido, When pide cualquier dato de cuentas, publicaciones o archivos, Then se le deniega.
- Given dos clics seguidos en «Publicar ahora», When se procesan, Then cada cuenta recibe una sola publicación.

## Points to clarify
- **suposición tomada** — «Administrador» son los roles OWNER y ADMIN que el CRM ya distingue (los que pasan la comprobación de gestión del equipo); MEMBER queda fuera. *Base:* respuesta de la dueña y los roles existentes en los permisos. *Riesgo:* si querías excluir también a ADMIN y dejar solo al dueño, cambia una condición.
- **suposición tomada** — La sección vive en Contenido e IA como una entrada nueva del menú. *Base:* el encargo la pide ahí. *Riesgo:* si prefieres otra ubicación, cambia solo la navegación.
- **suposición tomada** — Los permisos de acceso reutilizan los del área de contenido, sin un permiso nuevo. *Base:* equipo único y pequeño. *Riesgo:* si más adelante entra gente de ventas, habría que separarlo.
- **suposición tomada** — La clave de cifrado de tokens es una variable nueva e independiente de la de inicio de sesión. *Base:* si se rota la de sesión no deben perderse las cuentas conectadas. *Riesgo:* una variable más que configurar en Vercel.
- **suposición tomada** — «Publicar ahora» procesa las cuentas en la misma petición, sin esperar videos (solo imágenes). *Base:* una imagen se publica en segundos; la espera de procesamiento solo aparece con video en la fase 2. *Riesgo:* si Instagram tarda más de lo esperado con imágenes, se pasaría al esquema de revisión por reloj antes de lo previsto.
- **suposición tomada** — Las notificaciones de espacio usan el sistema de notificaciones existente con tipos nuevos. *Base:* ya existe y se muestra en el CRM. *Riesgo:* requiere ampliar un listado de tipos en la base.
- **suposición tomada** — Para publicar en Instagram la cuenta debe ser profesional (Empresa o Creador) y estar vinculada a una página de Facebook; si no lo está, el CRM lo explica al conectar y no crea la cuenta. *Base:* requisito de la API de publicación de Meta. *Riesgo:* clientes con cuenta personal no podrán conectarse hasta convertirla.
- **suposición tomada** — «Desconectar y borrar datos» borra lo que el CRM guarda (tokens, publicaciones registradas, archivos); NO borra las publicaciones ya hechas en Instagram o Facebook. *Base:* el encargo habla de datos del CRM. *Riesgo:* si esperabas que también las quite de la red, es otra función.
- **suposición tomada** — Mientras un archivo existe en el almacenamiento, es accesible por su dirección pública (las redes necesitan esa dirección para tomarlo). *Base:* Instagram y Facebook exigen una URL pública y el bucket es público por decisión de la dueña. *Riesgo:* imágenes aún no publicadas son técnicamente visibles a quien tenga la dirección; se reduce borrándolas pronto.
- **suposición tomada** — Una solicitud de eliminación de Meta se refiere a la persona de Meta que conectó las cuentas, y borra las cuentas y datos conectados por ella. *Base:* es el identificador que Meta envía. *Riesgo:* si dos personas del equipo conectan la misma página, el borrado de una no afecta a la otra conexión.
- **suposición tomada** — Un envío fallido sigue «pendiente de reintento» durante 7 días desde su último intento o hasta 3 intentos; después es definitivo y su archivo se borra. *Base:* sin tope, un fallo dejaría el archivo (y el espacio) retenido para siempre; 7 días coincide con la regla de respaldo del proveedor. *Riesgo:* pasados 7 días, reintentar exige volver a subir la imagen.
- **suposición tomada** — Los avisos de espacio se reinician si el uso baja 5 puntos por debajo de un umbral, de modo que ese umbral puede volver a avisar si se cruza de nuevo. *Base:* un único aviso para siempre silenciaría futuras alertas reales. *Riesgo:* si prefieres un solo aviso por umbral de por vida, se quita el reinicio.
- **decisión diferida** — Reloj externo cada minuto, programación, reintentos con espera creciente, renovación diaria de tokens y la reconciliación diaria del bucket contra la base: fase 2.
- **decisión diferida** — Presentar la app de Meta a revisión (cuentas de clientes sin rol): paralelo a la fase 1, lo gestiona la dueña; no bloquea la fase.
- **área no formulable** — Cómo se verá el consentimiento de un cliente cuando sus cuentas se conecten con la revisión aprobada: la persona que las conecta es del equipo, pero el cliente es titular de la cuenta; puede haber una cuestión de autorización o de contrato que todavía no sé enunciar.

## Revisions
- 2026-12-02 — Aprobación de la dueña con dos respuestas incorporadas: contacto `info@noxy.digital`; solo administradores desconectan cuentas y borran datos (nuevos criterios de aceptación; la acción deja de estar abierta al resto del equipo). Quedó una pregunta abierta propia del método: límites de peso y formato por red.

- 2026-12-03 — Enmienda aprobada por la dueña al revisar la maqueta de la pantalla: (1) el composer permite elegir «Ahora» o una fecha y hora; (2) `/contenido/social` muestra un calendario con lo publicado y lo programado (tocar un día abre el detalle, con enlace y «Reintentar»); (3) un cron externo gratuito (p. ej. cron-job.org) llama cada 5 minutos a un endpoint protegido con secreto que publica lo que ya toca, con el mismo reclamo atómico (un post programado nunca se publica dos veces). Coste $0; precisión de unos 5 minutos; la hora se interpreta en America/Cancun (UTC−5). Quedan fuera de la fase 1: reintento automático de fallos, renovación de tokens y reconciliación diaria.

## Clarifications
- 2026-12-03 — Criterios añadidos por la enmienda: **AC24** Given una imagen válida y cuentas elegidas, When se elige una fecha y hora futuras y se pulsa «Programar», Then el post queda «programada», aparece en el calendario ese día y NO se publica antes. **AC25** Given una publicación programada cuya hora ya llegó, When el cron externo llama al endpoint, Then se publica una sola vez por cuenta (dos llamadas simultáneas no duplican); Given que se llama sin el secreto, Then 401 sin tocar nada. **AC26** Given una fecha y hora pasadas o con más de 60 días, When se intenta programar, Then se rechaza con el motivo. **AC27** Given una publicación programada, When el equipo la cancela antes de su hora, Then no se publica y el archivo se borra y libera espacio.
- 2026-12-02 — ¿Límites de peso y formato por red? → Instagram: solo JPEG, ≤ 8 MB, proporción 4:5 a 1,91:1, ancho mínimo 320 px; Facebook: < 10 MB, JPEG o PNG. *Por qué:* documentación de Meta (Content Publishing, IG User Media, Photo); se rechaza antes de subir.
- 2026-12-02 — Contradicción: el spec cancelaba publicaciones «programadas o en borrador», que no existen en la fase 1 → se reemplazó por «preparada y descartada».
- 2026-12-02 — ¿Qué pasa con las subidas abandonadas hasta la fase 2? → limpieza perezosa de 24 horas al abrir Social Hub o subir un archivo. *Por qué:* sin ella el cupo de 8 GB se llenaría de archivos que nadie publicó y sin reloj no hay otra limpieza. Respuesta de la dueña: sí.
- 2026-12-02 — Cuatro suposiciones agregadas (Instagram profesional vinculado a Facebook; desconectar no borra lo publicado en las redes; archivos públicos por su dirección mientras existen; la eliminación de Meta se aplica a la persona que conectó) para veto de la dueña.
- 2026-12-02 — Análisis de consistencia (hallazgo #3): borrar un cliente de contenido dejaría archivos huérfanos en el almacenamiento y el uso real superaría lo contado. Decisión de la dueña: purgar los archivos al borrar un cliente (pantalla y MCP). Nuevos criterios.
- 2026-12-02 — Análisis (hallazgo #6): la tabla de auditoría se usa, no se quita. Decisión de la dueña: registrar desconexiones, eliminaciones/desautorizaciones de Meta, borrado de clientes con purga y envíos de resultado incierto.
