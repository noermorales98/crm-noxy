# Docs: orden (entrega 1 de 3)

- Qué: papelera de 30 días, borrar una carpeta conservando o eliminando lo de dentro, subir Markdown con carpeta sugerida, documentos en la ficha del cliente y guardar notas de citas en Reuniones.
- Por qué: borrar una carpeta no tenía vuelta atrás, no se podían subir archivos y lo hablado con un cliente quedaba lejos de sus documentos.
- Dónde: `src/lib/kb-*.ts`, `app/api/kb/`, `app/kb/papelera/`, `src/components/kb/`, `src/components/appointments/SaveNoteToDocs.tsx`. Plan en `02-DOCS/wiki/sdd/plans/documentos-editor-visual.md`.
- Resultado: 2429 pruebas en verde, más 22 contra una base MySQL temporal; 0 errores de tipos; compila. Tres revisores (funcionamiento, seguridad, pruebas): fallos reales corregidos. Las correcciones no pasaron una segunda ronda.
- Recorrido en el navegador (2026-12-26, base local con el SQL aplicado, organización de prueba ya borrada), a 1280 y 375 px: subir, sugerir, mover, borrar conservando y con todo, Deshacer, papelera, recuperar, enlace público apagado, guardar una cita en Reuniones, documentos del cliente, corte de red al subir y borrar solo con teclado. Sin scroll horizontal.
- Encontrado y corregido al recorrerlo: una carpeta vacía o con pocos documentos nunca se sugería (ahora basta con que el título la nombre) y «Pasa a el inicio». 2435 pruebas en verde.
- Sin hacer: revisión humana de lo que toca enlaces públicos, segunda ronda de revisión, y entrar como miembro sin permisos en pantalla.
- Antes de desplegar: aplicar `prisma/sql/kb-trash-meetings.up.sql`. Sin esas columnas, Docs no se puede leer.
- Pruebas con base: `KB_TEST_DATABASE_URL="mysql://root@127.0.0.1:PUERTO/kbtest" npm test`. Sin la variable se saltan.
