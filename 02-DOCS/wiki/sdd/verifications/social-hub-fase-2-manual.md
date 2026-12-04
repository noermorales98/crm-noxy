---
type: verification
timestamp: 2026-12-04T00:00:00-05:00
---
# Social Hub fase 2 — verificación manual (PENDIENTE)

Estado: **no ejecutada**. Requiere subir el código (hoy solo hay commits locales) y una cuenta real de prueba. Marcar cada fila con la fecha cuando se haga.

Antes: la migración de fase 2 ya está aplicada en la base compartida (2026-12-04). No hay variables de entorno nuevas; el cron de 5 minutos ya existente corre también el procesamiento de video y las revisiones diarias.

| # | Prueba | Resultado esperado | Hecha |
| --- | --- | --- | --- |
| 1 | Publicar un carrusel de 3 imágenes en Instagram | Sale con el orden elegido | — |
| 2 | Publicar un Reel de 20 s | Queda «Procesando» y pasa a «Publicada» sola | — |
| 3 | Publicar una Historia (imagen) | Sale en la cuenta | — |
| 4 | Subir un video de más de 15 min | Se rechaza antes de subir, con el motivo | — |
| 5 | Programar un Reel para dentro de 10 min | Sale a la hora, sin abrir el CRM | — |
| 6 | Publicar desde una pieza del calendario | La pieza pasa a «Subido» solo al completarse | — |
| 7 | Publicar en dos cuentas y forzar fallo en una | La pieza NO pasa a «Subido» | — |
| 8 | Cuenta con acceso vencido | Aviso «Reconectar» y notificación; sin repetirse | — |
| 9 | Pantalla en 375 px | Ventana usable, sin desbordes | — |
| 10 | Revisar tras 24 h el espacio usado | No hay archivos huérfanos en R2 | — |
