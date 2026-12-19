import assert from "node:assert/strict";
import test from "node:test";
import { statLayout } from "./stat-layout.ts";

test("columnas en escritorio según el número de cifras", () => {
  assert.deepEqual([1, 2, 3, 4].map((n) => statLayout(n).lgCols), [1, 2, 3, 4]);
  assert.equal(statLayout(5).lgCols, 5);
  assert.equal(statLayout(6).lgCols, 3);
  assert.equal(statLayout(7).lgCols, 4);
  assert.equal(statLayout(8).lgCols, 4);
  assert.equal(statLayout(9).lgCols, 4);
  assert.deepEqual([10, 11, 12].map((n) => statLayout(n).lgCols), [4, 4, 4]);
  assert.equal(statLayout(0).lgCols, 1);
});

test("sin cifras no hay reparto", () => {
  const l = statLayout(0);
  assert.deepEqual(l.baseSpans, []);
  assert.deepEqual(l.lgSpans, []);
});

test("en móvil (2 columnas) una cifra impar final ocupa las dos", () => {
  assert.deepEqual(statLayout(5).baseSpans, [1, 1, 1, 1, 2]);
  assert.deepEqual(statLayout(1).baseSpans, [2]);
  assert.deepEqual(statLayout(6).baseSpans, [1, 1, 1, 1, 1, 1]);
});

test("en escritorio la última fila queda llena: la última cifra se estira", () => {
  assert.deepEqual(statLayout(7).lgSpans, [1, 1, 1, 1, 1, 1, 2]); // 4 + 3 → la última ocupa 2
  assert.deepEqual(statLayout(9).lgSpans, [1, 1, 1, 1, 1, 1, 1, 1, 4]); // 4 + 4 + 1 → la última ocupa 4
  assert.deepEqual(statLayout(6).lgSpans, [1, 1, 1, 1, 1, 1]); // 3×2 exacto
  assert.deepEqual(statLayout(5).lgSpans, [1, 1, 1, 1, 1]);
});

test("cada fila se llena exactamente (sin huecos ni desbordes) en los dos tamaños, para 1 a 12 cifras", () => {
  for (let n = 1; n <= 12; n++) {
    const { lgCols, baseSpans, lgSpans } = statLayout(n);
    for (const [spans, cols] of [[baseSpans, 2], [lgSpans, lgCols]] as const) {
      assert.equal(spans.length, n);
      let used = 0;
      for (const s of spans) {
        assert.ok(s >= 1 && s <= cols, `n=${n}: span ${s} fuera de 1..${cols}`);
        used += s;
        assert.ok(used <= cols, `n=${n}: una cifra no cabe en lo que queda de la fila de ${cols}`);
        if (used === cols) used = 0;
      }
      assert.equal(used, 0, `n=${n}: la última fila de ${cols} columnas queda con hueco`);
    }
  }
});

/** Los spans que de verdad se aplican en escritorio: `lg:` gana al base solo si la clase `lg:` existe. El componente emite siempre una. */
test("en escritorio nunca se hereda el span de móvil (la clase lg es siempre explícita)", () => {
  for (let n = 1; n <= 12; n++) {
    const { lgCols, lgSpans } = statLayout(n);
    for (const s of lgSpans) assert.ok(s >= 1 && s <= lgCols);
    // El componente tiene una clase `lg:col-span-S` para todo S de 1 a 5, que cubre cualquier valor posible.
    assert.ok(Math.max(...lgSpans) <= 5, `n=${n}: span lg sin clase`);
  }
});
