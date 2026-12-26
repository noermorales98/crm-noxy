---
author: Noeli
branch: proyecto-rediseno
status: in-progress
---
# Ficha de proyecto rediseñada (/projects/:id)

## Intent
La dueña pidió rehacer y rediseñar `/projects/:id`. La crítica le dio 14/40: el resumen repetía cifras que ya dan las pestañas, los fallos se veían como «vacío» y casi nada se podía editar.

## Dirección
- **Idea:** la ficha es una mesa de trabajo, no un panel de cifras. Lo que toca hacer va primero.
- **Mundo visual:** el de `DESIGN.md`; no cambia.
- **Primera vista:** nombre y para quién es; debajo, «Qué sigue» a dos tercios y «Datos del proyecto» y «Materiales» a un tercio.
- **Pestañas:** Resumen, Tareas, Docs, Registrados, Correo e Historial. «Info» pasa al resumen.
- **Scroll:** listas con tope y enlace a su pestaña; una sola fila de pestañas en el teléfono.

## Scope
Dentro: la ficha, sus secciones, compartir, borrar y sus rutas. Hook y fila de tareas compartidos con `/tasks`.
Fuera: la lista `/projects`, el alta y la página pública `/proyecto/:token`, que sigue enseñando los mismos datos. Sin migración.

## Decisiones
- «Registrados» suma los envíos nuevos leyendo la tarea que crea el formulario y las notas de su deal. Si se borra esa tarea o ese deal, el registro deja de salir.
- Esos envíos nuevos no se añaden al enlace público: enseñaría datos personales en enlaces que ya están repartidos.

## Checklist
- [x] Tareas: hook y fila compartidos — prueba: contratos de `/tasks` y tipos
- [x] Cabecera, pestañas y resumen — prueba: vista con datos inventados a 1280 y 390 px
- [x] Editar proyecto, compartir y borrar — prueba: vista con datos inventados
- [x] Docs, correo, historial y registrados con carga, fallo y vacío — prueba: vista con datos inventados
- [x] Envíos nuevos en «Registrados» — prueba: `project-submission-types.test.ts`
- [x] Rutas: nombre obligatorio y textos en español — prueba: `project-detail-contract.test.ts`
- [x] Suite, tipos, eslint y compilación
- [x] Revisión independiente

## Evidence
- Envíos nuevos: 4 pruebas de lectura de deal y respuestas en verde.
- Rutas: contrato de nombre, textos en español y enlace público sin envíos nuevos en verde. No se ha guardado nada contra una base.
- Vista con datos inventados a 1280 px: resumen, tareas, docs, correo, historial, registrados, editar y compartir. A 390 px: resumen, tareas con fallo, registrados y resumen vacío, sin desborde lateral.
- Al volver de un correo o un doc, el foco regresa a su fila.
- Suite 2250 en verde, tipos sin errores y compilación correcta. eslint: solo `no-explicit-any` que ya estaban.
- Revisión independiente (nivel 1): seis hallazgos, los seis corregidos.
- No ejecutado: guardar, compartir o borrar contra una base; auditoría de dependencias.

## Next
Ver la ficha con datos propios. Se deshace con `git revert` de la fusión; no hay migración.
