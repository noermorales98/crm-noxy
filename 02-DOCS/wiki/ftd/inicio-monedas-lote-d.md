---
author: Noeli
branch: inicio-monedas
status: done
---
# Inicio · monedas, Lote D del audit (#6) y F4 de la critique

## Intent
Varias cifras de dinero de Inicio suman MXN y USD como si fueran la misma moneda y las muestran con `$` en dólares fijos. Una cifra que mezcla monedas es un número falso. Se muestra una cifra por moneda, igual que ya hace «Pipeline activo»; sin tipo de cambio, para no inventar datos.

## Scope
Dentro:
- Datos (`src/lib/dashboardData.ts`): `pendingPaymentsValue`, `clientPaymentStats.mrr` y el valor de cada etapa en `dealsByStage` pasan de `number` a `Money` (mapa moneda → importe). Los pagos de deals y de clientes ya traen su moneda.
- Formato (`src/lib/money-format.ts`, puro, probado): `formatMoney(importe, moneda)` y `formatMoneyMap`. Sustituye a `fmtMoney`/`moneyText` de `dashboardWidgets.tsx` (dedupe del P3 #21) y a `formatCurrency` en las cifras de dinero de widgets y pestañas.
- «Deals por etapa»: la barra se mide por valor solo si hay una única moneda; si hay varias, por número de deals (medir una barra con monedas mezcladas es el mismo error). Lógica pura `stageBarWidths` probada.
- Filas de «Mensualidades» y pestañas de Deals y Pagos: cada importe con su moneda.

Fuera: convertir monedas (sin tipo de cambio fiable); `pipelineValue` y `revenueThisMonth` del servidor que ningún widget consume (se anota; no se tocan); el MCP y otras pantallas que usen `/api/dashboard-data`.

## Checklist
- [x] Tests rojos (sumMoney, formatMoney, stageBarWidths, contrato de fuentes).
- [x] Funciones puras en verde.
- [x] Datos, widgets y pestañas cableados; contrato en verde.
- [x] `rsc risk`, revisor fresco, tests, tsc, build.
- [x] Navegador: «Deals por etapa» y las cifras por moneda con datos reales (MXN y USD).

## Evidence
- Rojo por aserción: 13 fallos en la primera tanda y 5 tras el revisor. Verde: `npm test` 1630 pass / 0 fail; `tsc` 0; `npm run build` exit 0 (en el worktree, con su propio `.next`).
- `rsc risk`: tier 1. Revisor fresco ronda 1: F1 (moneda única leída por posición, no por la no nula) fixed; F2 (barra pequeña redondeada a 0 y valores negativos) fixed con mínimo 2% y recorte a 0; F3 (cada pago de cliente trae su propia moneda, no la del cliente) fixed: ahora se usa la del pago; F4 (lógica inline sin pruebas) fixed: `mergeStageGroups` y `pendingMoney` puros y probados; F5 irrelevante. No hubo segunda ronda: los arreglos son de funciones puras con tests propios.
- Equivalencia contra la BD local: conteos de deals por etapa y valores por moneda idénticos; MRR 800 USD igual. Pagos pendientes: 0 filas en la BD local (comparación trivial).
- Navegador (worktree en :3003, sesión real): «Cotizado (4)» pasaba de `$68K` (sumaba MXN y USD) a `$68,000 MXN · $50 USD`; las barras van por número de deals (25/25/100/25 %) porque hay dos monedas.
- No verificado en pantalla: «Pagos por cobrar» y «MRR clientes» con varias monedas (la BD local tiene clientes solo en USD y no tiene pagos); solo por tests unitarios.
- Anotado, no tocado: `pipelineValue` y `revenueThisMonth` del servidor suman sin moneda pero ningún widget los usa.

## Next
Hecho. La rama `inicio-monedas` espera fusión en main. Siguiente: Lote E (colores).
