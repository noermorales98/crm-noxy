---
author: Noeli
branch: proteger-smtp
status: done
---
# La contraseña de correo guardada solo va a su servidor

## Intent
Quien puede editar una empresa podía poner su propio servidor, dejar la contraseña vacía y recibir la guardada. Pasaba al probar el envío y al guardar.

## Scope
Dentro: `smtp`, `smtp/test` e `imap` de `/api/companies/[id]`, y la ventana de cuenta de Correo.
Fuera, pendiente de decidir: exigir el permiso de Correo para tocar estas cuentas (hoy basta con CRM).

## Decisiones
- La guardada solo sirve si servidor, puerto, usuario y conexión segura son los mismos (`src/lib/mail-target.ts`).
- Al conservarla no se reescribe el servidor: dos peticiones a la vez no pueden mezclarlos.
- Quitar el servidor borra también su contraseña.

## Checklist
- [x] Regla y rutas — prueba: `mail-target.test.ts`, suite, tipos y compilación
- [x] Ventana de cuenta — prueba: vista con datos inventados
- [x] Revisión independiente

## Evidence
- 2026-12-25, tras la última edición: `npm test` 2245 de 2245; `tsc` y `next build` terminan en 0. `rsc risk`: tier 1.
- Revisor de seguridad con contexto limpio: no logró sacar la contraseña. Dio 5 hallazgos, todos corregidos: prueba de contrato rota, un espacio corregido que no se guardaba, la prueba de envío usa lo guardado y no lo recibido, la ventana pregunta al servidor si hay contraseña, y ya no queda una contraseña sin servidor.
- Vista a 1280 px: los dos campos de contraseña llegan vacíos y dicen «Déjala en blanco para conservar la guardada». El aviso al cambiar de servidor no se vio en pantalla; su regla tiene prueba.
- No ejecutado: prueba contra un servidor de correo real y contra la base.

## Next
Decidir si estas cuentas exigen el permiso de Correo.
