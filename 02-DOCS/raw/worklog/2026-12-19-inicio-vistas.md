# 2026-12-19 · Inicio: vistas editables por persona (rama `inicio-vistas`)

- Hecho: spec aprobada, plan rev. 4 y tareas T001–T008 en la rama `inicio-vistas` (commits locales, sin fusionar ni subir). Vistas de partida «Mi día», «Ventas» y «Contenido»; cada persona crea, renombra, borra y restaura hasta 8; Inicio abre en la última usada; widget nuevo «Publicaciones de la semana».
- Por qué: la crítica de Inicio pedía que cada rol viera lo suyo sin editar el panel a mano cada vez. Las vistas de partida son virtuales hasta la primera acción y solo entonces se guardan.
- Cambios de esquema: `prisma/add_dashboard_views.sql` y `rollback_dashboard_views.sql`. El SQL se aplica en producción ANTES de desplegar; el código tolera que la tabla falte.
- Decisiones no obvias: transacción en `READ COMMITTED` con bloqueo por persona (hallado contra MySQL real), crear una vista la abre, nombres sin invisibles. Detalle en `02-DOCS/wiki/sdd/decisions.md`.
- Resultado: `npm test` 1975/0, `tsc` sin errores, `npm run build` verde. Verificado en navegador y contra MySQL local. Informe: `02-DOCS/wiki/sdd/verifications/inicio-vistas-2026-12-19.md`.
- Siguiente: revisión de cierre, aprobación humana de la fusión (tier 2) y aplicar el SQL en producción antes de desplegar.
