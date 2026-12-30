---
author: Noeli
branch: main
status: done
---
# Historial de ventas: ganadas sin archivar = «En proceso»

## Intent
Una venta recién ganada no salía en `/pipeline/historial` porque la lista solo traía deals archivados. Debe salir al momento como «En proceso» y pasar a «Confirmada» al archivarse.

## Scope
- Dentro: consulta `/api/deals/archived`, pantalla del historial, selector de año, revisión del archivado automático.
- Fuera: los perdidos siguen saliendo solo archivados; no se cambia ningún ajuste ni dato de producción.

## Checklist
- [x] La consulta incluye ganadas sin archivar, y no los perdidos sin archivar — prueba: `sales-history.test.ts`.
- [x] El mes se corta en la zona horaria de la organización, igual que el «Cierre» (antes en UTC: una venta del 31 por la noche caía en el mes siguiente) — prueba: `sales-history.test.ts`.
- [x] Etiquetas «En proceso» / «Confirmada» y conteo en los totales — prueba: navegador.
- [x] El selector de año incluye siempre el año en curso — prueba: `sales-history.test.ts`.
- [x] Revisar el archivado automático en producción.

## Evidence
- `sales-history.test.ts` 7/7. Suite completa: 2619 pasan, 0 fallan, 24 omitidas (sin el cambio: 2612, 0 y 24).
- `next build` termina bien; `tsc` sin errores fuera de las pruebas; `eslint` limpio en lo tocado.
- Navegador (localhost:3000, base local): «Libro de Azucena Ramírez», ganado sin archivar, sale como «En proceso»; los archivados, como «Confirmada»; el total MXN dice «1 en proceso»; con «Perdidos» solo sale el archivado.
- Revisor (nivel de riesgo 1): sin fallos; 2 detalles menores aceptados: los gráficos usan la zona del navegador, no la de la organización; una URL escrita a mano con mes 13 devuelve 500.
- Seguridad: `npm audit` da 33 avisos en dependencias (5 críticos), ajenos a este cambio (no toca `package.json`).
- No ejecutado: archivar un deal desde la pantalla y ver cambiar la etiqueta; probar en producción.

### Archivado automático
- Existe: Ajustes → «Auto-archivar deals ganados (días)» (`autoArchiveDays`, 0 = desactivado), con el cron diario `auto-archive`. Solo archiva la última etapa ganadora; los perdidos, nunca.
- Producción: funciona cada día a las 7:00 (Cancún). El valor se deduce en 10 días: Hugo ganado 18-nov → archivado 29-nov; Azucena 17-dic → 28-dic. La base local también tiene 10. No se leyó la pantalla de Ajustes de producción.
- Además, el cierre mensual archiva las ganadas del mes al empezar el siguiente, aunque no hayan cumplido los días.

## Next
Push (despliega en Vercel) cuando Noeli lo pida. No hay cambios de base de datos.
