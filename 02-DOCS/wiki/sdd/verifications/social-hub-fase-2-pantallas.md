---
type: reference
timestamp: 2026-12-04T00:00:00-05:00
---
# Social Hub fase 2 — referencia de pantallas (T114)

Referencia escrita de lo que se construyó en T115 y T116. Se ajusta si se pide otra cosa; los cambios de texto o de orden no tocan la lógica.

## Ventana «Nueva publicación»
1. **Tipo** (control de tres opciones): Publicación · Reel · Historia. Cambiar el tipo limpia los archivos elegidos (los de un tipo no sirven para otro).
2. **Archivos**
   - Publicación: JPEG o PNG, de 1 a 10. Con más de una aparece «Portada» en la primera y flechas para mover cada imagen. Hay botón «Agregar más imágenes» hasta 10.
   - Reel: un video MP4 o MOV.
   - Historia: una imagen o un video.
   - Cada archivo muestra vista previa, medidas, duración (video) y peso, y un «×» para quitarlo.
3. **Revisión instantánea por red**: con los archivos y las cuentas elegidas, el motivo (por ejemplo «Instagram: el video dura más de 15 minutos») aparece en rojo antes de subir nada y el botón queda deshabilitado.
4. **Publicar en / Texto / Cuándo**: igual que en la fase 1.
5. **Al publicar** el pie muestra el paso: «Revisando los archivos…» → «Subiendo archivo 2 de 4…» (barra de avance por archivo) → «Preparando la publicación…» → «Enviando a las redes…». Si algo falla a mitad, lo ya subido se descarta y no ocupa espacio.

## Detalle del día
- Etiqueta del tipo junto a la hora cuando no es una publicación simple.
- Estados por cuenta: Publicada · **Procesando** (la red está procesando el video; la pantalla se refresca sola cada 30 s) · Publicando · **Reintentará** (falla pasajera con reintento automático) · **Reconectar** (botón que lleva a conectar de nuevo) · Sin confirmar · Falló · Pendiente.
- «Reintentar» no aparece mientras la red procesa ni cuando ya hay un reintento automático.

## Aviso «Reconectar»
Franja amarilla sobre el calendario cuando una cuenta del cliente perdió el acceso: «La cuenta X perdió el acceso. Mientras tanto no se puede publicar en ella.» + botón «Reconectar».

## Calendario de contenido (T116)
En la ventana de una pieza, junto a «Avisar por WhatsApp», el botón **Publicar en redes**: abre la misma ventana con el texto de la pieza precargado y el tipo sugerido (reel/video → Reel, historia → Historia, el resto → Publicación). La pieza pasa a **Subido** solo cuando la publicación queda completa en todas las cuentas; si una falla, la pieza no cambia. Sin cuentas vigentes, el botón explica y enlaza a Social Hub. La vista pública del cliente no lleva el botón.
