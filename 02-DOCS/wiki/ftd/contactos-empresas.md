---
author: Noeli
branch: contactos-empresas
status: done
---
# Contactos y Empresas: empresa libre y arreglos de la crítica

## Intent
Un contacto puede trabajar en una empresa que no merece ficha propia. Antes solo se podía elegir una ficha existente de una lista cerrada.

## Scope
Dentro: `/contacts`, `/contacts/:id`, `/companies`, sus API, y los sitios que muestran la empresa del contacto (cotizaciones, correo, importar en Clientes).
Fuera: campo de empresa en Suscripciones y en deals, las herramientas del asistente (MCP) y las pantallas de proyectos, tipos de cita y disponibilidad (solo crítica).

## Decisiones
- Columna nueva `Contact.companyName`, nula. La ficha (`companyId`) manda sobre el texto; nunca se guardan las dos.
- Lo escrito que coincide con una ficha se enlaza solo. Crear la ficha es una casilla, apagada por defecto.
- `companyName` va omitida por defecto en `src/lib/db.ts`: si la base no tiene la columna, todo sigue y solo se rechaza guardar un nombre suelto.
- Un nombre escrito que coincide con una ficha se enlaza también en el servidor, aunque la lista no llegara a cargar.
- Al borrar una empresa, sus contactos conservan el nombre como texto.

## Checklist
- [x] Reglas puras (`src/lib/contact-company.ts`) — prueba: `contact-company.test.ts`
- [x] Columna, SQL de ida y vuelta, y API — prueba: tipos, suite y columna en `noxy_local`
- [x] Ventana de contacto con empresa libre — prueba: tipos y suite
- [x] Empresas: borrado con cifras, correo de envío sin datos de otra empresa, buscador — prueba: tipos y suite
- [x] Revisión independiente: tres revisores, sin nada bloqueante; sus 5 hallazgos de lógica y 5 pruebas, dentro
- [x] Visto en pantalla a 1280 y 390 px con datos inventados

## Evidence
Última pasada, después del último cambio (2026-12-25):
- Pruebas: 2252 bien, 0 mal. Tipos y compilación limpios. Estilo: 0 errores en lo nuevo (5 avisos).
- Consultas nuevas contra `noxy_local`, solo lectura: `companyName` se omite por defecto y llega cuando se pide.
- En pantalla con datos inventados (1280 y 390 px): guardar una empresa escrita manda solo el nombre; escribir «clinica sol» enlaza la ficha «Clínica Sol»; un fallo del servidor conserva lo escrito; Escape cierra primero la lista; al salir con cambios pregunta; el correo de envío no enseña el formulario si falla la carga; borrar una empresa dice cuántos correos, campañas y formularios se van.
- `npm audit`: 33 avisos en dependencias. Son anteriores: esta rama no cambia dependencias.

No ejecutado:
- Escritura real en la base (crear y editar contactos, crear la ficha): las pruebas en pantalla simulan el servidor.
- La base sin la columna: el reintento solo está probado con un fallo simulado.
- `/contacts/:id` y las cotizaciones en pantalla: necesitan sesión y muestran datos reales. Revisadas por código.

Volver atrás: `git revert` de la fusión y, después, `prisma/sql/contact-company-name.down.sql` (se pierden los nombres escritos a mano).

## Next
Noeli aprobó la fusión en local el 2026-12-25. Junto con `main`: 2278 pruebas en verde, tipos y compilación correctos. **Antes de subir a producción hay que aplicar `prisma/sql/contact-company-name.up.sql`.**
