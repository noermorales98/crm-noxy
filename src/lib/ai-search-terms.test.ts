import assert from "node:assert/strict";
import test from "node:test";
import { recordTerms, searchTerms } from "./ai-search-terms.ts";

test("searchTerms: sin acentos, sin muletillas, únicas y con tope", () => {
  assert.deepEqual(searchTerms("Dame el guión del reel de Cafetería Ñandú sobre café"), ["guion", "reel", "cafeteria", "nandu", "cafe"]);
  assert.deepEqual(searchTerms("hola"), []);
  assert.equal(searchTerms("reel reel REEL").length, 1);
});

test("recordTerms: nombres propios sí (también de 3 letras), palabras del CRM no", () => {
  assert.deepEqual(recordTerms("¿Qué tareas pendientes hay de Ana con Clínica Sanar?"), ["ana", "clinica", "sanar"]);
  assert.deepEqual(recordTerms("resumen de ventas del mes"), []);
  assert.ok(!recordTerms("una cita con ana").includes("ana"), "sin mayúscula, tres letras son ambiguas");
  assert.ok(recordTerms("Uno Dos Tres Cuatro Cinco Seis Siete Ocho").length <= 5);
});
