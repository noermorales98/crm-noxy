# 2026-12-15/16 · Crítica de Impeccable: arreglos y decisiones

- Hecho: `/impeccable critique` de todo el CRM (20/40, 46 hallazgos) y arreglos en ocho tandas; después, las decisiones de la dueña (F22, F29, F36, F38, F39, F40, F45). Commits locales en main: c58396e, 8da3faf, a48df80, 3f770ef y el de F22/F40/F45. Sin push.
- Por qué: la crítica encontró textos mezclados (lead/trato/deal), controles de menos de 44px, papeleras sueltas en cada fila, un tema (Plata) con el botón principal en gris de deshabilitado y documentos de diseño que no coincidían con el código.
- Archivos clave: `app/pipeline/page.tsx` (tablero móvil y lista por etapa), `src/components/Sidebar.tsx` (nombres cortos), `src/components/MobileBottomTabBar.tsx` (plana), `src/lib/crm-navigation.ts` (barra móvil por defecto), `src/components/ai/ChatSettings.tsx` (modelo en Ajustes), `DESIGN.md`, `PRODUCT.md` (glosario).
- Resultado: `npm test` 1430 OK tras cada tanda; verificado en el navegador a 375px y 1280px.
- Detalle y evidencia: `02-DOCS/wiki/ftd/critica-crm-arreglos.md`, `02-DOCS/wiki/ftd/decisiones-critica.md`.
- Siguiente: push cuando la dueña quiera (cada push despliega en Vercel).
