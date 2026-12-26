import assert from "node:assert/strict";
import test from "node:test";
import { requestCreate, takePrefill } from "./useCreateIntent.ts";

function screen(pathname: string) {
  const went: string[] = [];
  const events: string[] = [];
  Object.assign(globalThis, { window: { location: { pathname }, dispatchEvent: (event: CustomEvent<string>) => events.push(event.detail) } });
  return { went, events, go: (href: string) => void went.push(href) };
}

test("lo escrito no viaja en la dirección y se usa una sola vez", () => {
  const { went, go } = screen("/projects");
  requestCreate("correo", "/emails", go, { to: "ana@ejemplo.mx" });
  assert.deepEqual(went, ["/emails?nuevo=correo"]);
  assert.deepEqual(takePrefill("correo"), { to: "ana@ejemplo.mx" });
  assert.equal(takePrefill("correo"), undefined);
});

test("en la misma pantalla avisa sin navegar, y otra ventana no recibe esos datos", () => {
  const { went, events, go } = screen("/tasks");
  requestCreate("tarea", "/tasks", go, { title: "Llamar" });
  assert.deepEqual([went, events], [[], ["tarea"]]);
  assert.equal(takePrefill("contacto"), undefined);
  assert.equal(takePrefill("tarea"), undefined, "quedó descartado");
});

test("caduca, y una petición sin datos borra los de la anterior", (t) => {
  const { go } = screen("/tasks");
  t.mock.timers.enable({ apis: ["Date"] });
  requestCreate("tarea", "/tasks", go, { title: "Vieja" });
  t.mock.timers.tick(30_001);
  assert.equal(takePrefill("tarea"), undefined);
  requestCreate("tarea", "/tasks", go, { title: "Vieja" });
  requestCreate("tarea", "/tasks", go);
  assert.equal(takePrefill("tarea"), undefined);
});
