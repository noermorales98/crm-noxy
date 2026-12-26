---
type: spec
title: Empresa libre en un contacto
slug: contactos-empresa-libre
status: draft — pendiente de la aprobación de Noeli
branch: contactos-empresas
timestamp: 2026-12-25T00:00:00Z
topic: sdd
---

# Spec — Empresa libre en un contacto

## Problem & why
Un contacto puede trabajar en una empresa que no merece ficha propia en el CRM. La ventana de contacto solo dejaba elegir una ficha existente de una lista cerrada.

## Cost of not building it
O se crean fichas de empresa que nadie usa, o el contacto se queda sin decir dónde trabaja.

## The cheapest alternative
Escribir la empresa en el apellido o en una nota. No se puede buscar ni agrupar por ella, y sale mal en las cotizaciones.

## Goals
- Escribir cualquier nombre de empresa en un contacto sin crear una ficha.
- Seguir pudiendo elegir una ficha existente.
- Poder crear la ficha en el mismo paso, solo si se pide.

## Non-goals / out of scope
- Un campo de empresa en Suscripciones o en deals.
- Convertir en bloque los nombres escritos en fichas, o al revés.
- Escribir el nombre libre desde el asistente o el MCP.

## Users & context
Noeli y su equipo, al dar de alta o editar personas en Contactos.

## What the user can do
- Escribir un nombre de empresa o elegir una ficha de las sugerencias.
- Marcar «Crear también la ficha en Empresas».
- Quitar la empresa de un contacto.

## What result they get
El nombre sale en la lista, la búsqueda, la vista por empresa, la ficha del contacto, las cotizaciones y el correo, venga de una ficha o escrito a mano.

## What it must respect
- Cada organización solo ve y enlaza sus empresas.
- La migración es aditiva y reversible (`prisma/sql/contact-company-name.up.sql` y `.down.sql`).
- Si la base aún no tiene la columna, los contactos se siguen viendo y guardando; solo se rechaza el nombre suelto, con un aviso.

## How it proves it
Pruebas de `src/lib/contact-company.test.ts`, suite, tipos y compilación; ventana vista a 1280 y 390 px con datos inventados.

## Behaviour
- **Ficha y texto:** nunca se guardan los dos; la ficha manda.
- **Mismo nombre que una ficha:** se enlaza sola, sin mirar tildes ni mayúsculas.
- **Crear ficha:** si ya hay una con ese nombre se usa esa.
- **Empresa con contactos ocultos:** se avisa antes de guardar, porque el contacto no saldrá en la lista.
- **Borrar una empresa:** sus contactos se quedan y conservan el nombre como texto.
- **Fallo al guardar:** la ventana sigue abierta con lo escrito y el motivo.

## Acceptance criteria
- [ ] AC1 Guardar un contacto con una empresa escrita no crea ninguna ficha.
- [ ] AC2 Elegir una ficha guarda el enlace y borra el nombre escrito.
- [ ] AC3 Con la casilla marcada se crea una sola ficha y el contacto queda enlazado.
- [ ] AC4 Buscar por el nombre escrito encuentra el contacto.
- [ ] AC5 Sin la columna en la base, la lista carga y guardar un nombre suelto da un aviso claro.

## Points to clarify
- **suposición tomada** — al borrar una empresa conviene conservar su nombre en los contactos. *Riesgo:* quedan nombres que ya no interesan.
- **suposición tomada** — la casilla de crear ficha va apagada por defecto. *Riesgo:* un clic más para quien sí la quiere.
