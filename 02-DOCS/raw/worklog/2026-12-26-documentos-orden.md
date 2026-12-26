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

## Cierre de lo pendiente y segunda revisión (2026-12-26, tarde)

Sobre `f58cd7c5`. Nada subido por esta sesión.

**Casos que faltaban**
- Permisos, probados con dos cuentas: con Docs y sin Citas, 403 al leer y al guardar la nota, y la cita no abre. Con Citas y sin Docs, 403 y no hay botón «Guardar en Docs» ni lista de documentos en la ficha del cliente.
- «Nuevo documento» en la ficha del cliente: se crea relacionado, con el título listo para escribir, y sale en su lista.

**Segunda revisión (funcionamiento, seguridad, pruebas): nada que bloquee. Corregido:**
- La carpeta sugerida por el título exige el nombre completo, con palabras cortas y números («Plan 2026» ya no recibe «Plan de comidas 2025»).
- Subir a una carpeta recién borrada: el destino pasa al inicio, que es lo que enseña el selector.
- Cambiar de carpeta por API o MCP comprueba el destino en la misma operación que escribe (sin ciclos ni páginas colgadas de lo borrado).
- Recuperar de la papelera relee quién lo verá antes de preguntar.
- Relacionar con un proyecto público pide confirmación (ya pasaba antes). Solo se relaciona con fichas de la propia organización (ya pasaba antes).
- La limpieza de 30 días va antes que el archivado y no depende de él.
- Pruebas nuevas de conexiones: 16 roturas provocadas, 16 detectadas.

**Control:** 2449 pruebas en verde, 0 fallos, 23 saltadas (las de base de datos, pasadas aparte: 24/24); tipos 0; ningún error de estilo nuevo en lo tocado; compila. Recorrido en el 3000 de los avisos nuevos, la papelera y la subida.

**Sin hacer**
- Guardar una cita: el aviso de quién la verá se calcula al abrir la ventana, no al pulsar «Guardar».
- Crear una página dentro de una carpeta visible desde fuera avisa después de crearla (nace vacía; ya pasaba).
- Estas correcciones no han pasado una tercera revisión independiente.
- Confirmar que el cron `auto-archive` está dado de alta: sin él, lo caducado deja de verse pero no se elimina.
- Acta: `02-DOCS/wiki/sdd/verifications/documentos-editor-visual-entrega-1-2026-12-26-r2.md`. Se escribió después de apagar la sincronización, que subía `02-DOCS/wiki` a la rama pública `rsc/knowledge`.
