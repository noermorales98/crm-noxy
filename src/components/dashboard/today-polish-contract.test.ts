import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Contrato del Lote G (critique de Inicio F21–F24, F27). TodayStrip importa UI que node no resuelve: se lee el texto fuente.
const strip = readFileSync(new URL("./TodayStrip.tsx", import.meta.url), "utf8");

test("F21 el rojo de una fila atrasada va solo en el cuándo, no en el tipo", () => {
  const type = strip.slice(strip.indexOf("{typeLabel(row)}") - 220, strip.indexOf("{typeLabel(row)}"));
  assert.doesNotMatch(type, /text-danger/, "el tipo sigue en rojo");
  const when = strip.slice(strip.indexOf("{row.when}") - 220, strip.indexOf("{row.when}"));
  assert.match(when, /row\.overdue \? "font-semibold text-danger"/);
});

test("F22 toda fila reserva la columna de acción de ancho fijo; las filas sin acción llevan un hueco oculto en móvil", () => {
  assert.match(strip, /const ACTION_COL = "[^"]*\bsm:w-32\b[^"]*"/, "la columna pierde su ancho fijo");
  assert.match(strip, /<span className=\{ACTION_COL\}>/, "la acción va dentro de la columna");
  assert.match(strip, /row\.canComplete \?/, "hay rama para filas sin acción");
  assert.match(strip, /<span aria-hidden="true" className=\{cn\(ACTION_COL, "max-sm:hidden"\)\} \/>/, "el hueco de las filas sin acción");
});

test("F24 en pantallas pequeñas «Marcar hecho» es solo un icono de 44 px; desde 640 px, el texto", () => {
  assert.match(strip, /aria-label=\{`Marcar hecho: \$\{row\.title\}`\}/);
  assert.match(strip, /className="max-sm:w-11 max-sm:px-0"/, "ancho 44 y sin relleno en móvil");
  assert.match(strip, /<HugeiconsIcon icon=\{Tick02Icon\}[^>]*className="sm:hidden"[^>]*aria-hidden="true"/, "icono solo en móvil");
  assert.match(strip, /<span className="max-sm:sr-only">Marcar hecho<\/span>/, "texto visible desde 640 px");
});

test("F23 la cabecera muestra el total de lo visible más lo oculto, y no lo muestra si una fuente falló", () => {
  assert.match(strip, /todayCountLabel\(rows\.length, todayMoreTotal\(model\.more\)\)/);
  assert.match(strip, /model\.failed\.length > 0 \? undefined : todayCountLabel/);
});

test("F27 los fallos de carga ofrecen «Reintentar» con estado de espera", () => {
  assert.match(strip, /startTransition\(\(\) => router\.refresh\(\)\)/);
  assert.match(strip, /loading=\{pending\}/);
  const noModel = strip.slice(strip.indexOf("No se pudo cargar Hoy") - 200, strip.indexOf("No se pudo cargar Hoy") + 300);
  assert.match(noModel, /<RetryButton \/>/, "sin modelo no hay Reintentar");
  const failedBlock = strip.slice(strip.indexOf("model.failed.length > 0 &&"));
  assert.match(failedBlock, /<RetryButton \/>/, "con fuentes fallidas no hay Reintentar");
});
