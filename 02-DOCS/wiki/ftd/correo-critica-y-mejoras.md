# Correo: crítica con Impeccable y mejoras

## Intención
Que leer, responder y ordenar el correo en `/emails` sea fiable y claro, en escritorio y en móvil, sin perder nada de lo que ya había.

## Crítica (2026-12-24): 17/40
Dos evaluaciones independientes. Detector: 0 hallazgos en código. En navegador saltaron 3 reglas (2 falsos positivos, 1 discutible).

| Heurística | Nota | Motivo |
|---|---|---|
| Visibilidad del estado | 2 | Fallos de carga mudos; en móvil abrir un correo no daba señal |
| Mundo real | 2 | HTML crudo al escribir; jerga |
| Control y libertad | 2 | Sin desarchivar ni deshacer; Atrás no servía |
| Consistencia | 2 | Diálogos y menús distintos; azul fijo |
| Prevención de errores | 1 | Hora de envío errónea, adjuntos perdidos, configuración borrable |
| Reconocer antes que recordar | 2 | Iconos sin texto, engranaje oculto, sin extracto |
| Flexibilidad | 1 | Sin reenviar, responder a todos, atajos ni lote |
| Estética | 3 | Limpia, con repetición |
| Recuperación de errores | 1 | Errores mudos, en inglés o crudos |
| Ayuda | 1 | Configurar una cuenta no tenía guía |

### P0
- **F1** Los saltos de línea se perdían al enviar.
- **F2** «Responder» mostraba HTML crudo (hasta 1,5 millones de caracteres).
- **F3** La hora programada viajaba sin zona: en un servidor en UTC saldría 5 horas antes.

### P1
F4 carga fallida con correos de otra carpeta · F5 configuración vacía que podía borrar la cuenta · F6 borradores sin adjuntos · F7 sin responder a todos ni reenviar · F8 acciones que fallaban en silencio · F9 sin señal al abrir en móvil · F10 no se podía desarchivar · F11 programados indistinguibles · F12 Atrás no funcionaba · F13 confirmación sin teclado · F14 configuración no accesible · F16 errores crudos o en inglés · F17 solo 50 correos.

### P2 y P3
F15, F18–F20, F23–F30, F32–F36, F38–F44: menú móvil, filas, textos de botones, varios destinatarios, tamaños, esqueletos, vacíos, IA que sustituía lo escrito, contador, imágenes en Spam.

## Alcance
**Sidebar**
- El contador cuenta correos sin leer de Entrada, no avisos.
- «Configurar» de cada cuenta siempre visible; «Conectar cuenta»; un error ya no parece «Sin cuentas».

**Lista**
- Quién, asunto, extracto, hora y clip. La cuenta solo se nombra si hay varias.
- Carpeta y correo abierto viven en la dirección (`?box=`, `?correo=`): Atrás funciona y el aviso de correo nuevo abre ese correo.
- Busca en toda la carpeta, en el servidor. «Cargar más» hasta 500.
- Cargando, error con «Reintentar» y un vacío propio por carpeta.

**Lectura**
- «Mover a Entrada», «No es spam», «Deshacer», reenviar, responder a todos y cancelar un programado.
- En Spam no se cargan imágenes remotas hasta pedirlo.
- Se conserva `syncSeen(...)`: ver `notificaciones-vistas-al-abrir.md`.

**Redactar**
- Se escribe texto normal. El correo citado va aparte, plegado, y se puede quitar.
- Los borradores guardan adjuntos. Los errores se quedan junto a los botones. Solo pregunta al cerrar si algo cambió.

**Servidor**
- Las respuestas llevan la referencia del original, para quedar en la misma conversación.
- La sincronización guarda todos los destinatarios y la copia. Solo vale para correos nuevos.

## Fuera (pendiente)
- F21 selección en lote y atajos · F22 enlazar correo con contacto y deal · F31 respuesta en línea · F37 tema Plata oscuro, global.
- Una respuesta programada sale sin la referencia del original.
- Hecho después: las contraseñas de correo ya no salen de `/api/companies`. Ver `empresas-sin-contrasenas.md`.

## Tareas
- [x] Crítica escrita
- [x] P0 y P1
- [x] P2 y P3 del alcance
- [x] Navegador: escritorio, tableta y móvil
- [x] Pruebas, tipos y build

## Evidencia
- `npm test`: 2159 pasan, 0 fallan. `npx tsc --noEmit`: sin errores. `npm run build`: compila. Lint: sin errores nuevos.
- Navegador, base local, con las escrituras interceptadas: ningún correo real se envió, borró ni archivó.
- Escritorio 1440: lista, lectura, responder, reenviar con adjunto, editar borrador, validación, programar (9:30 local → 14:30 UTC), fallo de envío, archivar y spam con «Deshacer», no leído, confirmación de eliminar, búsqueda sin resultados, carpeta vacía, carga, error y sin cuenta.
- Móvil 390: sin desborde, todos los controles de 44 px o más, Atrás vuelve a la fila.
- Oscuro simulado con el tema Plata: 0 textos por debajo de 4,5:1 en lista y lectura.
- Base local, en una transacción deshecha: sustituir adjuntos de un borrador y cancelar un programado (la segunda vez no hace nada).
- **Sin probar**: un envío real por SMTP, la sincronización con destinatarios múltiples, guardar o probar una cuenta real y varias cuentas a la vez.

### Antes y después
| | Antes | Después |
|---|---|---|
| Responder | Código HTML en el mensaje | Mensaje vacío y cita plegada |
| Fila | 3 líneas con la cuenta repetida | Quién, asunto y extracto |
| Cuentas en móvil | Sin acceso | En el menú de carpetas |
| Atrás | Salía de Correo | Vuelve a la lista o a la carpeta |
| Fallo de carga | Correos de otra carpeta | Mensaje y «Reintentar» |

## Siguiente paso
Enviar una respuesta de prueba a una dirección propia antes de desplegar. Desplegar solo cuando se pida (push a `main`).

## Ajuste del 2026-12-25

Noeli pidió quitar la barra negra que salía bajo el campo activo al redactar. Al escribir se ve el cursor. El desplegable «Cuenta», que no tiene cursor, se marca con un fondo suave solo al usar el teclado (`FIELD_ROW` en `app/emails/page.tsx`).
