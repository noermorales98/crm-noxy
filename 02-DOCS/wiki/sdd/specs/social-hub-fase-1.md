---
type: spec
title: Social Hub, fase 1 — cuentas de Instagram y Facebook, medios con tope y publicar una imagen
description: QUÉ y POR QUÉ de la fase 1 del Social Hub — conectar Instagram y Facebook por cliente, subir medios con límite y borrado automático, páginas legales y publicar una imagen ahora.
tags: [sdd, spec, social-hub, contenido]
timestamp: 2026-12-02T00:00:00Z
topic: sdd
slug: social-hub-fase-1
status: draft
---

# Spec — Social Hub, fase 1

> Slug: `social-hub-fase-1` · Status: draft · Created: 2026-12-02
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
- Programar para más tarde, el calendario de lo programado y el reintento automático por el reloj externo: fase 2. En la fase 1 solo existe «Publicar ahora».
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
- Conectar o desconectar una cuenta de Instagram o de Facebook (página) de un cliente de contenido.
- Subir una imagen y publicarla ahora en una o varias de las cuentas conectadas de ese cliente, con un texto base y un texto distinto por cuenta si quiere.
- Ver el estado de cada cuenta destino (publicada o fallida), el enlace de la publicación y el error legible si falló, y reintentar solo la cuenta que falló.
- Ver cuánto espacio de medios se usa y qué publicaciones aún retienen archivos.
- Desconectar una cuenta y borrar sus datos.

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
- Los avisos por correo usan el envío de correo que el CRM ya tiene; no se agrega otro proveedor.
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
- **Borrado:** se borra el archivo cuando todas las cuentas de la publicación quedaron publicadas, o fallaron de forma definitiva. No se borra mientras haya cuentas que pueden reintentar. Si la publicación se cancela o elimina antes de publicarse, también se borra. El enlace y el estado permanecen; solo se pierde el archivo.
- **Independencia entre redes:** si una cuenta falla, las demás siguen; la publicación queda «parcial» y se puede reintentar solo la que falló. Un reintento de una publicación cuyo archivo ya se borró pide volver a subirlo.
- **Respaldo del bucket:** queda documentado cómo crear en el proveedor de almacenamiento una regla que elimine cualquier objeto a los 7 días.
- **Tokens vencidos:** al intentar usar una cuenta cuyo acceso expiró o fue revocado, la cuenta pasa a «reconectar» y se avisa; no se publica.
- **Edge cases:** imagen demasiado pesada o formato no admitido por la red elegida → se rechaza antes de subir con el motivo; subida abandonada → su archivo queda sin publicación y se limpia en la fase 2 con la reconciliación (mientras tanto actúa la regla de 7 días); dos clics seguidos en «Publicar ahora» no publican dos veces en la misma cuenta; la cuenta publicó pero la respuesta se perdió → no se republica sin que la persona lo pida.
- **Error paths:** el motivo del fallo se muestra en lenguaje claro y nunca incluye tokens ni datos de otra cuenta; una autorización cancelada en la red vuelve al CRM sin crear la cuenta; una firma inválida en los avisos de Meta se rechaza sin borrar nada.
- **Datos y eliminación:** «Desconectar y borrar datos» quita tokens, métricas, publicaciones y archivos de esa cuenta. Meta puede pedir la eliminación o avisar que el usuario revocó el acceso: lo primero borra sus datos y devuelve código y enlace de estado; lo segundo marca las cuentas como desconectadas.
- **Páginas legales:** contienen lo indicado en el encargo (datos que se recopilan, uso, redes integradas y declaración de Uso Limitado de Google, no venta de datos, borrado automático de archivos, seguridad, retención y revocación, derechos ARCO de la LFPDPPP, menores de 18, cambios y contacto; términos de servicio; pasos y plazo máximo de 30 días para eliminar datos), con aviso de que son un texto base y conviene revisión legal. Responsable: Noxy Digital Studio, Cancún, Quintana Roo; contacto por correo configurado y WhatsApp +52 998 172 5547.

## Acceptance criteria
- Given una persona sin sesión, When abre `/privacidad`, `/terminos` y `/eliminacion-de-datos`, Then ve cada página en español con su fecha de última actualización y el pie del sitio enlaza a las tres.
- Given la página de privacidad, When se lee, Then contiene la declaración de Uso Limitado de Google, los derechos ARCO y la forma de revocar acceso en cada red.
- Given un miembro del equipo y un cliente de contenido, When conecta una cuenta de Instagram y una página de Facebook con rol en la app de Meta, Then ambas aparecen como conectadas bajo ese cliente y ninguna respuesta del CRM contiene los tokens.
- Given que el usuario cancela la autorización en Meta, When vuelve al CRM, Then no se crea ninguna cuenta y ve un mensaje claro.
- Given una cuenta conectada, When el equipo sube una imagen válida y pulsa «Publicar ahora» en Instagram y Facebook, Then ambas publicaciones aparecen en las redes y el CRM muestra «publicada» con el enlace de cada una.
- Given una publicación donde Instagram tiene éxito y Facebook falla, When termina, Then queda «parcial», Instagram conserva su enlace, Facebook muestra su error, y el archivo NO se borra mientras Facebook pueda reintentar.
- Given esa publicación parcial, When se reintenta solo Facebook y funciona, Then la publicación queda completa y el archivo se borra.
- Given una publicación con todas las cuentas publicadas, When termina, Then el archivo ya no existe en el almacenamiento, el espacio usado baja en su peso y el enlace y el estado siguen visibles.
- Given 7,95 GB usados, When se intenta subir un archivo que supera los 8 GB en total, Then la subida se bloquea y se muestra el espacio libre y las publicaciones que retienen archivos.
- Given que el uso cruza el 70 %, When ocurre, Then se crea una notificación y se envía un correo; When el uso sigue por encima del 70 % y baja o sube sin cruzar otro umbral, Then no se vuelve a avisar; When cruza el 85 % y luego el 95 %, Then hay un aviso por cada umbral.
- Given una publicación programada o en borrador con archivos, When se cancela o elimina, Then sus archivos se borran.
- Given una solicitud de eliminación de datos firmada por Meta, When llega, Then los datos de ese usuario se borran y la respuesta incluye un código y un enlace a `/eliminacion-de-datos?code=…` que muestra el estado.
- Given una solicitud de Meta con firma inválida, When llega, Then se rechaza y no se borra nada.
- Given un aviso de desautorización firmado, When llega, Then las cuentas de ese usuario quedan «desconectadas».
- Given una cuenta cuyo acceso fue revocado, When se intenta publicar, Then no se publica y la cuenta queda marcada para reconectar.
- Given un visitante o un usuario sin acceso a contenido, When pide cualquier dato de cuentas, publicaciones o archivos, Then se le deniega.
- Given dos clics seguidos en «Publicar ahora», When se procesan, Then cada cuenta recibe una sola publicación.

## Points to clarify
- **pregunta abierta** — ¿Cuál es el límite de peso y los formatos de imagen aceptados por cada red para esta fase (por ejemplo JPEG y PNG hasta qué MB)? Hay que confirmarlo contra la documentación vigente de Meta antes del plan.
- **pregunta abierta** — ¿Qué correo es el «contacto» para los avisos de espacio y las páginas legales (el que hoy configura el CRM para enviar, u otro)? Se necesita el valor para configurar el aviso.
- **pregunta abierta** — ¿Qué roles del equipo pueden desconectar y borrar datos de una cuenta: todo el equipo con acceso a contenido, o solo dueña y administradores?
- **suposición tomada** — La sección vive en Contenido e IA como una entrada nueva del menú. *Base:* el encargo la pide ahí. *Riesgo:* si prefieres otra ubicación, cambia solo la navegación.
- **suposición tomada** — Los permisos de acceso reutilizan los del área de contenido, sin un permiso nuevo. *Base:* equipo único y pequeño. *Riesgo:* si más adelante entra gente de ventas, habría que separarlo.
- **suposición tomada** — La clave de cifrado de tokens es una variable nueva e independiente de la de inicio de sesión. *Base:* si se rota la de sesión no deben perderse las cuentas conectadas. *Riesgo:* una variable más que configurar en Vercel.
- **suposición tomada** — «Publicar ahora» procesa las cuentas en la misma petición, sin esperar videos (solo imágenes). *Base:* una imagen se publica en segundos; la espera de procesamiento solo aparece con video en la fase 2. *Riesgo:* si Instagram tarda más de lo esperado con imágenes, se pasaría al esquema de revisión por reloj antes de lo previsto.
- **suposición tomada** — Las notificaciones de espacio usan el sistema de notificaciones existente con tipos nuevos. *Base:* ya existe y se muestra en el CRM. *Riesgo:* requiere ampliar un listado de tipos en la base.
- **decisión diferida** — Reloj externo cada minuto, programación, reintentos con espera creciente, renovación diaria de tokens y reconciliación del bucket: fase 2.
- **decisión diferida** — Presentar la app de Meta a revisión (cuentas de clientes sin rol): paralelo a la fase 1, lo gestiona la dueña; no bloquea la fase.
- **área no formulable** — Cómo se verá el consentimiento de un cliente cuando sus cuentas se conecten con la revisión aprobada: la persona que las conecta es del equipo, pero el cliente es titular de la cuenta; puede haber una cuestión de autorización o de contrato que todavía no sé enunciar.
