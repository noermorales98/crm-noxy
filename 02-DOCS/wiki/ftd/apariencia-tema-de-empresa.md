---
author: Noeli
branch: main
status: done
---

# Apariencia: elegir tema cuando la empresa tiene uno fijado

## Intent
En Ajustes → Apariencia, elegir un tema decía «Tema guardado» pero la pantalla no cambiaba.

## Causa
La empresa tenía un tema propio (`Organization.themeId`), que gana al personal. El menú de la cuenta lo explicaba; Apariencia no, y dejaba pulsar.

## Scope
- `ThemeSelector.tsx`: con tema de empresa, un aviso dice cuál es y los temas quedan desactivados. Dueño y administradores tienen «Quitar el tema de la empresa»; los demás ven a quién pedírselo.
- La regla no cambia: el tema de la empresa sigue ganando al personal.

## Checklist
- [x] Fallo reproducido en el navegador.
- [x] Aviso, botón y temas desactivados, con prueba de contrato.
- [x] Sin tema de empresa, todos los temas se aplican, se guardan y siguen tras recargar.

## Límites
- El aviso para quien no administra la empresa no se ha visto en el navegador.

## Evidence
- Base local: recorridos los temas uno a uno en Apariencia; `npm test`, `tsc` y `eslint` sin fallos.
- Antes de subir (2026-12-26): `npm test` 2565 y `app/**/*.test.ts` 22 en verde (24 omitidas), `tsc`, `eslint` de lo tocado y `next build` correctos. Sin cambios de esquema.
- Volver atrás: `git revert` del commit.
