import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { DOMParser as PMParser, type Slice } from "prosemirror-model";
import { undo } from "prosemirror-history";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { kbSchema } from "./kb-doc-schema.ts";
import { kbKeys } from "./kb-doc-commands.ts";
import { pastedTextSlice } from "./kb-doc-paste.ts";
import { KbSheetController, type KbSheetOptions } from "./kb-sheet.ts";

const { window } = new JSDOM("<!doctype html><body></body>");
for (const name of ["document", "navigator", "Node", "HTMLElement", "MutationObserver", "getComputedStyle", "DOMParser"] as const) Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
Object.defineProperty(globalThis, "window", { value: window, configurable: true });
globalThis.requestAnimationFrame = ((run: FrameRequestCallback) => setTimeout(run, 0)) as unknown as typeof requestAnimationFrame;

const ONE = "11111111-1111-4111-8111-111111111111";
const TWO = "22222222-2222-4222-8222-222222222222";
const COPY = "33333333-3333-4333-8333-333333333333";
const src = (id: string) => `/api/kb/images/${id}`;
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

function sheet(value: string, upload: NonNullable<KbSheetOptions["images"]>["upload"] = async () => ({ ok: true, src: src(ONE) })) {
  const seen = { saved: value, copied: [] as string[], said: [] as string[] };
  const controller = new KbSheetController();
  controller.setOptions({
    label: "Texto", listId: "lista", nodeViews: {},
    onChange: (markdown) => (seen.saved = markdown),
    notify: (message) => seen.said.push(message),
    images: { upload, copyHere: async (id) => (seen.copied.push(id), { ok: true, src: src(COPY) }) },
  });
  controller.mount(document.body.appendChild(document.createElement("div")), value);
  return { controller, seen };
}
type Inside = { view: EditorView; paste: (view: EditorView, event: unknown, slice: Slice) => boolean };
function paste(controller: KbSheetController, slice: Slice, data: Record<string, string>) {
  const inside = controller as unknown as Inside;
  inside.paste(inside.view, { clipboardData: { files: [], getData: (type: string) => data[type] ?? "" } }, slice);
}

test("pegar no copia las imágenes que ya estaban: quien edita por un enlace pudo escribir la de una página que no ve", async () => {
  const { controller, seen } = sheet(`Hola\n\n![logo](${src(ONE)})`);
  paste(controller, pastedTextSlice("una nota"), { "text/plain": "una nota" });
  await settle();
  assert.deepEqual(seen.copied, []);
  assert.match(seen.saved, /una nota/);

  // Tampoco al copiar y pegar dentro de la página una que ya estaba.
  paste(controller, pastedTextSlice(`![logo](${src(ONE)})`), { "text/plain": "logo" });
  await settle();
  assert.deepEqual(seen.copied, []);

  // La que sí viene en lo pegado se copia, y solo cambia esa.
  const box = document.createElement("div");
  box.innerHTML = `<p>foto <img src="${src(TWO)}"></p>`;
  paste(controller, PMParser.fromSchema(kbSchema).parseSlice(box), { "text/html": box.innerHTML, "text/plain": "foto" });
  await settle();
  assert.deepEqual(seen.copied, [TWO]);
  assert.ok(seen.saved.includes(src(ONE)) && seen.saved.includes(src(COPY)) && !seen.saved.includes(src(TWO)));

  // Pegada otra vez, también queda con la dirección propia, sin otra copia.
  paste(controller, PMParser.fromSchema(kbSchema).parseSlice(box), { "text/html": box.innerHTML, "text/plain": "foto" });
  await settle();
  assert.deepEqual(seen.copied, [TWO]);
  assert.equal(seen.saved.split(src(COPY)).length, 3);
  assert.ok(!seen.saved.includes(src(TWO)));
});

test("una subida que falla se puede reintentar o quitar, y nunca se guarda a medias", async () => {
  let works = false;
  const { controller, seen } = sheet("Hola", async () => (works ? { ok: true, src: src(ONE) } : { ok: false, error: "No se subió la imagen." }));
  const file = new File([new Uint8Array([1])], "foto.png", { type: "image/png" });
  const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>(".kb-upload button")].find((one) => one.textContent === label)!;

  controller.addFiles([file]);
  await settle();
  assert.equal(seen.saved, "Hola");
  works = true;
  button("Reintentar").click();
  await settle();
  assert.ok(seen.saved.includes(src(ONE)));
  assert.equal(document.querySelector(".kb-upload"), null);

  works = false;
  const before = seen.saved;
  controller.addFiles([file]);
  await settle();
  button("Quitar").click();
  assert.equal(document.querySelector(".kb-upload"), null);
  assert.equal(seen.saved, before);

  controller.addFiles([new File(["<svg/>"], "x.svg", { type: "image/svg+xml" })]);
  assert.equal(seen.said.length, 1);
});

test("cerrar la hoja con una subida a medias avisa", async () => {
  const { controller, seen } = sheet("Hola");
  controller.addFiles([new File([new Uint8Array([1])], "foto.png", { type: "image/png" })]);
  controller.destroy();
  await settle();
  assert.equal(seen.said.length, 1);
  assert.match(seen.said[0], /foto\.png/);
});

test("deshacer un cambio de fuera recupera el texto exacto, y lo que se escribe después no reescribe lo demás", () => {
  const first = "*   uno\n*   dos\n\n_segundo_ parrafo\n\nultimo";
  const { controller, seen } = sheet(first);
  controller.setValue(first.replace("ultimo", "cambiado por otra persona"));
  assert.ok(controller.run(undo));
  assert.equal(seen.saved, first);
  const { view } = controller as unknown as Inside;
  view.dispatch(view.state.tr.insertText("!", view.state.doc.content.size - 1));
  assert.equal(seen.saved, `${first}!`);
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.content.size - 3, view.state.doc.content.size - 1)));
  const { start, end, text } = controller.readSelection();
  assert.equal(`${first}!`.slice(start, end), "ultimo!");
  assert.equal(text, "ultimo!");
});

test("abrir no guarda; pegar un título en un documento con texto no lo sustituye", () => {
  const odd = "*   uno\n\n\n__dos__\n";
  const { controller, seen } = sheet(odd);
  let writes = 0;
  const { options } = controller as unknown as { options: KbSheetOptions };
  controller.setOptions({ ...options, onChange: (markdown) => (writes++, (seen.saved = markdown)), onTitle: () => assert.fail("no era una página vacía") });
  const { view } = controller as unknown as Inside;
  view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
  assert.equal(writes, 0);
  paste(controller, pastedTextSlice("# Plan\n\nmás"), { "text/plain": "# Plan\n\nmás" });
  assert.equal(writes, 1);
  assert.match(seen.saved, /uno[\s\S]*dos[\s\S]*Plan[\s\S]*más/);
});

test("el eco tardío de lo que se acaba de escribir no pisa lo nuevo", () => {
  const { controller, seen } = sheet("Hola");
  const { view } = controller as unknown as Inside;
  view.dispatch(view.state.tr.insertText(" a", 5));
  const early = seen.saved;
  view.dispatch(view.state.tr.insertText("b", 7));
  controller.setValue(early);
  assert.equal(view.state.doc.textContent, "Hola ab");
  controller.setValue("De otra persona");
  assert.equal(view.state.doc.textContent, "De otra persona");
});

test("atajos al escribir y teclas de formato", () => {
  const typed = (keys: string) => {
    const { controller, seen } = sheet("");
    const { view } = controller as unknown as Inside;
    for (const letter of keys) {
      const { from, to } = view.state.selection;
      if (!view.someProp("handleTextInput", (handle) => handle(view, from, to, letter, () => view.state.tr.insertText(letter, from, to)))) view.dispatch(view.state.tr.insertText(letter, from, to));
    }
    return { controller, view, saved: () => seen.saved };
  };
  for (const [keys, want] of [["## Alto", "## Alto"], ["- uno", "- uno"], ["3. tres", "3. tres"], ["> cita", "> cita"], ["[] tarea", "- [ ] tarea"], ["es **muy** claro", "es **muy** claro"], ["es *algo* raro", "es *algo* raro"]]) assert.equal(typed(keys).saved(), want, keys);
  const press = (name: string, mark: string) => {
    const { view, saved } = typed("hola");
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 5)));
    kbKeys(() => {})[name](view.state, view.dispatch, view);
    assert.equal(saved(), `${mark}hola${mark}`, name);
  };
  press("Mod-b", "**");
  press("Mod-i", "*");
  press("Mod-Shift-x", "~~");
  const { view, saved } = typed("a");
  kbKeys(() => {})["Shift-Enter"](view.state, view.dispatch, view);
  view.dispatch(view.state.tr.insertText("b"));
  assert.match(saved(), /^a(?: {2}|\\)\nb$/);
});

test("si el documento cambia con la ventana abierta, se guarda en su dibujo y no en el de al lado", () => {
  const drawing = (text: string) => `\`\`\`mermaid\nflowchart TD\n  n1["${text}"]\n\`\`\``;
  const edited = { kind: "diagram" as const, direction: "TD", steps: [{ id: "n1", text: "B editado", shape: "paso" as const }], arrows: [] };
  const open = () => {
    const made = sheet(`hola\n\n${drawing("A")}\n\n${drawing("B")}\n\nfin`);
    const { doc } = made.controller.view!.state;
    made.controller.editVisual(doc.child(0).nodeSize + doc.child(1).nodeSize);
    assert.equal(made.controller.getSnapshot().dialog, "diagram");
    return made;
  };
  const moved = open();
  moved.controller.view!.dispatch(moved.controller.view!.state.tr.insertText("x", 1));
  moved.controller.saveVisual(edited);
  assert.equal(moved.seen.saved, `xhola\n\n${drawing("A")}\n\n${drawing("B editado")}\n\nfin`);
  // Llega el texto de otra persona con más bloques cambiados alrededor: sigue siendo su dibujo, no uno nuevo.
  const outside = open();
  outside.controller.setValue(`otra cosa\n\n${drawing("C")}\n\nnuevo\n\n${drawing("B")}\n\nfin distinto`);
  outside.controller.saveVisual(edited);
  assert.equal(outside.seen.saved, `otra cosa\n\n${drawing("C")}\n\nnuevo\n\n${drawing("B editado")}\n\nfin distinto`);
  // Alguien lo quitó: lo escrito en la ventana no se pierde.
  const gone = open();
  const { state } = gone.controller.view!;
  gone.controller.view!.dispatch(state.tr.delete(state.selection.from, state.selection.to));
  gone.controller.saveVisual(edited);
  assert.match(gone.seen.saved, /n1\["A"\]/);
  assert.match(gone.seen.saved, /B editado/);
});

test("con dos dibujos iguales, si otra persona quita el que se cambia, el otro no se toca", () => {
  const drawing = '```mermaid\nflowchart TD\n  n1["A"]\n```';
  const { controller, seen } = sheet(`uno\n\n${drawing}\n\ndos\n\n${drawing}`);
  controller.editVisual(controller.view!.state.doc.child(0).nodeSize);
  controller.setValue(`uno\n\ndos\n\n${drawing}`);
  controller.saveVisual({ kind: "diagram", direction: "TD", steps: [{ id: "n1", text: "Nuevo", shape: "paso" }], arrows: [] });
  assert.match(seen.saved, /n1\["A"\]/);
  assert.match(seen.saved, /Nuevo/);
});
