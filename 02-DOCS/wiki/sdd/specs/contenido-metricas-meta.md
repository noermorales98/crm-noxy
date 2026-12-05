---
type: spec
title: Spec — Métricas de Instagram y Facebook guardadas en el CRM (entrega 1 de 6 de «Contenido conectado»)
description: QUÉ y POR QUÉ de guardar en el CRM el rendimiento de las cuentas y publicaciones de Instagram y Facebook, para que el historial empiece a acumularse y el ranking de virales se arme solo.
tags: [sdd, spec, social-hub, contenido, metricas]
timestamp: 2026-12-04T00:00:00Z
topic: sdd
slug: contenido-metricas-meta
status: draft
---

# Spec — Métricas de Instagram y Facebook guardadas en el CRM

> Slug: `contenido-metricas-meta` · Status: draft · Created: 2026-12-04
> Inherits: [constitution](../constitution.md) · Continúa: [Social Hub fase 2](social-hub-fase-2.md) (publicar) · Anticipado en `02-DOCS/wiki/ftd/social-hub-setup.md` («`instagram_manage_insights` se pide en la fase 3»).

## Contexto: entrega 1 de 6
La dueña pidió que todo `/contenido` esté relacionado, que el análisis de cada video publicado y los virales vivan en «Videos y viralidad», y que el CRM mida lo que hoy mide Metricool (referencia: el PDF mensual «Social Media Insights» de Kmorfin, 27 páginas). Es demasiado para una sola spec, así que se parte en entregas, cada una con su ciclo spec → plan → código:

1. **Esta spec:** guardar las métricas de Instagram y Facebook y mostrarlas como ranking en «Videos y viralidad».
2. Cimientos de la pantalla: marca activa compartida, ficha de pieza única y calendario con capa de publicado.
3. Reportes mensuales en el CRM y descargables en PDF, con gráficas.
4. Recordatorios que reaccionan a lo publicado y Asistente que aprende de los resultados.
5. Métricas de YouTube (depende de conectar YouTube).
6. Métricas de TikTok (depende de conectar TikTok).

Se empieza por esta porque **la historia solo se puede guardar desde el día en que se empieza a medir**: cada semana de retraso es una semana que nunca estará en los reportes.

## Problem & why
El CRM publica en Instagram y Facebook pero no lee cómo les va: no guarda seguidores, alcance, vistas, guardados, compartidos ni demografía. El ranking de «Videos y viralidad» se llena a mano importando un CSV o un PDF. Para tener reportes mensuales y saber qué contenido funciona hay que mirar Metricool, que es otra herramienta, con otra suscripción y sin relación con las piezas del calendario. Además, las gráficas de crecimiento («últimos 12 meses») necesitan una foto diaria que hoy nadie toma.

## Cost of not building it
Se sigue pagando y consultando Metricool, copiando números a mano al ranking y sin poder cruzar resultado con la pieza que lo originó. Y cada día que pasa sin guardar fotos diarias se pierde para siempre un punto de la historia de seguidores y alcance de cada cuenta (la red solo permite mirar unas semanas hacia atrás).

## The cheapest alternative
Seguir con Metricool y, cuando haga falta, importar su PDF o CSV a «Videos y viralidad» con el importador que ya existe. Resuelve ver los números, pero: los números llegan a mano y con retraso, no se enlazan con la pieza, y el CRM no genera sus propios reportes. No resuelve el objetivo de que el CRM mida por sí mismo.

## Goals
- Guardar, para cada cuenta de Instagram y Facebook conectada, una **foto diaria** de su comunidad y su alcance, y su **demografía** una vez al mes.
- Guardar, para cada publicación de esas cuentas (incluidas las subidas fuera del CRM), sus números en varios momentos tras publicarse, para ver cómo evolucionan.
- Que «Videos y viralidad» muestre un **ranking automático** de publicaciones por marca con las columnas que Metricool muestra, enlazado con la pieza del calendario cuando la publicación salió del CRM.
- Que el equipo sepa en todo momento **si una cuenta se está midiendo bien** y, si no, por qué y qué hacer.
- No romper nada de lo que ya funciona: publicar, reintentar, borrar y reconectar siguen igual.

## Non-goals / out of scope
- Reportes mensuales, gráficas y PDF (entrega 3). Aquí solo se guardan los datos y se muestra el ranking.
- Marca activa compartida, ficha de pieza única y calendario con capa de publicado (entrega 2).
- Recordatorios por viralidad y contexto de resultados en el Asistente (entrega 4).
- YouTube y TikTok (entregas 5 y 6).
- Historias: sus números solo viven poco tiempo en la red; se decide aparte.
- Publicar, editar o borrar nada en las redes desde esta función: **solo lectura**.
- Importar históricos de Metricool (opcional, más adelante).
- Comparaciones entre marcas y recomendaciones de la IA.

## Users & context
La dueña de la agencia y su equipo de contenido, que administran varias marcas, cada una con su página de Facebook y su Instagram. Hoy consultan Metricool al cierre de mes para entregar un reporte a cada cliente. Quieren dejar de depender de otra herramienta y que el resultado de cada video se vea junto a su guion y su calendario.

## What the user can do
- **Volver a conectar** una cuenta para conceder el permiso de estadísticas. Pueden hacerlo quienes ya pueden conectar cuentas hoy.
- **Ver el ranking** de publicaciones de una marca en «Videos y viralidad», ordenarlo por la métrica que quieran y abrir la publicación en la red o la pieza del calendario.
- **Ver el estado de medición** de cada cuenta: al día, sin permiso de estadísticas, con menos de 100 seguidores (sin demografía), acceso vencido.
- **Pedir una actualización** de una cuenta sin esperar a la siguiente pasada automática, con un límite razonable para no agotar a la red.
- Quien no tenga el módulo de contenido no ve nada de esto, y nadie ve métricas de otra organización.

## What result they get
Referencia aprobada por la dueña: el PDF «Social Media Insights» de Metricool (noviembre 2026), en concreto la tabla «Ranking de reels» (pág. 9) y «Ranking de posts» (pág. 14): una fila por publicación con fecha y hora, miniatura, texto, vistas, alcance, me gusta, guardados, comentarios, compartidos y engagement, y un enlace a la publicación. En el CRM la tabla vive dentro de «Videos y viralidad» y añade la columna de la pieza vinculada. El boceto de pantalla se aprueba antes de construirla (ver Points to clarify).

## What it must respect
- **Solo lectura en las redes:** esta función nunca publica, edita ni borra. (Decisión de la fase 1: la publicación solo ocurre por orden explícita de una persona.)
- **Un solo reloj externo:** no se añade otro cron; la recolección cuelga del reloj de 5 minutos y de las tareas diarias que ya existen.
- **Tokens:** nunca se muestran, registran ni salen en una respuesta; los errores de Meta se guardan saneados (decisión «Detalle saneado de los errores de Meta por destino»).
- **Borrado de datos:** al desconectar una cuenta, o cuando Meta avisa de eliminación de datos, sus métricas se borran junto con el resto (constitución #5 y las páginas legales publicadas).
- **Organización y marca:** toda lectura y escritura queda atada a la organización y a la marca de la cuenta (constitución #11, #18).
- **Listas con tope:** ninguna consulta de lista crece sin límite (constitución #23).
- **Migración manual:** las tablas nuevas se aplican a mano y **antes** de desplegar el código que las usa, solo con el OK de la dueña (constitución #15 y la regla de las fases 1 y 2).
- **Publicar no depende de medir:** una cuenta conectada antes de este cambio, o sin el permiso de estadísticas, sigue publicando con normalidad.
- **No inventar ceros:** un dato que la red no entrega (menos de 100 seguidores, publicación de un tipo sin esa métrica) se muestra como «no disponible», nunca como 0.
- **Texto visible en español** y la UI respeta los tokens del CRM (constitución #13); 375 px sin scroll horizontal (constitución #22).

## How it proves it
- Pruebas automáticas de cada regla (guardar, no duplicar, no inventar ceros, borrar al desconectar, no filtrar tokens, aislar organizaciones), sin llamar a Meta de verdad.
- Una **verificación manual con una cuenta real**, anotada en `02-DOCS/wiki/sdd/verifications/contenido-metricas-meta.md`: comparar al menos tres números del ranking con los que muestra la propia app de Instagram, y comprobar que tras dos pasadas diarias hay dos fotos de la cuenta y no una duplicada.
- La evidencia de que nada se publicó ni se borró durante la verificación (registro de auditoría sin eventos de publicación).

## Behaviour
- **Main path:** una cuenta con permiso de estadísticas se mide sola cada día: se guarda su foto del día, se leen sus publicaciones recientes y se guardan sus números actuales; cada publicación vuelve a medirse a las 24 horas, a los 3, 7 y 30 días. Al conectar o reconectar, se leen sus últimas publicaciones para tener contexto desde el primer día. Una vez al mes se guarda la demografía.
- **Edge cases:**
  - Cuenta con menos de 100 seguidores: se guarda todo salvo demografía, y el estado lo explica.
  - Publicación subida fuera del CRM: aparece en el ranking marcada «fuera del CRM».
  - Publicación borrada en la red: se conserva lo ya medido y se marca como borrada.
  - Misma publicación leída dos veces el mismo día: no se duplica; manda el dato más reciente.
  - Cuenta conectada antes del cambio: su estado dice «falta permiso de estadísticas; reconecta», sin afectar a publicar.
  - La red limita las consultas: se reintenta más tarde sin perder lo ya guardado.
- **Error paths:** si el acceso venció, la cuenta pasa a «hay que reconectar» (como ya ocurre al publicar). Si la red falla, el estado dice qué pasó con un mensaje saneado y el siguiente intento ocurre solo. Nunca se muestra un token ni un mensaje crudo de la red.

## Acceptance criteria
- Given una cuenta con el permiso de estadísticas, When corre la pasada diaria dos días seguidos, Then existen dos fotos de esa cuenta (una por día) y ninguna duplicada.
- Given una publicación hecha desde el CRM y medida, When se abre «Videos y viralidad» de su marca, Then aparece en el ranking con sus números y el enlace a su pieza del calendario.
- Given una publicación subida directamente en Instagram, When corre la pasada, Then aparece en el ranking marcada «fuera del CRM».
- Given una cuenta con menos de 100 seguidores, When se mide, Then la demografía figura «no disponible» y los demás números se guardan.
- Given una métrica que la red no entrega para ese tipo de publicación, When se muestra el ranking, Then la celda dice «—» y no 0.
- Given una cuenta conectada antes de este cambio, When se intenta medir, Then su estado dice que falta el permiso de estadísticas y publicar en ella sigue funcionando.
- Given una publicación de más de 30 días, When pasa el tiempo, Then no se vuelve a medir de forma automática.
- Given una cuenta cuyo acceso venció, When corre la pasada, Then la cuenta pasa a «hay que reconectar» y no se reintenta cada pasada.
- Given una respuesta de error de la red que incluye un token, When se guarda el estado, Then el token no aparece en la base, en la pantalla ni en los registros.
- Given una cuenta desconectada con «Borrar datos», When termina, Then no quedan fotos, números de publicaciones ni demografía de esa cuenta.
- Given dos organizaciones con cuentas distintas, When una consulta el ranking, Then solo ve las suyas.
- Given que la red limita las consultas, When ocurre a mitad de la pasada, Then lo ya guardado se conserva y la pasada continúa en el siguiente turno.
- Given cualquier medición, When termina, Then el registro de auditoría no contiene ningún evento de publicar, editar o borrar.
- Given una cuenta en medición, When una persona pide actualizar, Then se actualiza una vez y las peticiones repetidas en pocos minutos se rechazan con un aviso claro.

## Points to clarify
- **suposición tomada** — (antes pregunta abierta, resuelta 2026-12-04) El acceso estándar basta mientras la app esté en Desarrollo y quien conecta tenga rol en ella. *Base:* pruebas GET reales con el rol de administradora: lectura de medios de Instagram, `reach` de la cuenta y `reach/views/saved/shares/total_interactions` de una publicación respondieron bien; permisos `instagram_manage_insights` y `read_insights` en «Listo para la prueba»; configuración de Login for Business 1688039226438854 ya los incluye. *Riesgo:* para conectar cuentas de clientes sin rol en la app harán falta acceso avanzado y verificación de empresa (el portfolio figura «Sin verificar»); eso es un requisito externo pendiente de la dueña.
- **suposición tomada** — Las estadísticas de página de Facebook se piden con el token de página que el CRM ya guarda cifrado por cuenta, nunca con el token de usuario. *Base:* la prueba con token de usuario devolvió «(#190) This method must be called with a Page Access Token». *Riesgo:* el nombre de la métrica de seguidores de página (`page_follows`) no está comprobado; si Graph la rechaza, el estado de la cuenta lo dirá y se probará con `followers_count` del objeto página.
- **pregunta abierta** — Boceto del ranking en «Videos y viralidad» (columnas, orden por defecto, dónde va la columna de la pieza): se presenta antes del plan para aprobarlo.
- **suposición tomada** — Las estadísticas son un permiso **opcional**: si la persona no lo concede en Meta, la cuenta se conecta igual para publicar y su estado lo señala. *Base:* publicar es lo ya probado en producción. *Riesgo:* si se exigiera, las cuentas actuales quedarían bloqueadas hasta reconectar.
- **suposición tomada** — Cada publicación se vuelve a medir a las 24 h y a los 3, 7 y 30 días, y no más. *Base:* los números de una publicación se estabilizan en pocos días y así se cuida el límite de consultas. *Riesgo:* un video que se vuelva viral después de 30 días no se actualizaría.
- **suposición tomada** — Al conectar se leen las últimas 50 publicaciones de cada cuenta para tener contexto desde el primer día. *Base:* la red permite leer números de publicaciones antiguas. *Riesgo:* si el límite de consultas lo impide, se reduce el número.
- **suposición tomada** — La historia diaria de seguidores y alcance empieza el día de la conexión, salvo lo poco que la red devuelva hacia atrás. *Base:* es un límite de la red, comprobado en su documentación. *Riesgo:* ninguno aceptado; es una limitación.
- **decisión diferida** — Métricas de historias, importar históricos de Metricool y alertas por video viral.
- **área no formulable** — Qué cuenta como «viral» (umbral, relativo a cada marca o absoluto); se afina cuando haya datos reales de algunas semanas.
