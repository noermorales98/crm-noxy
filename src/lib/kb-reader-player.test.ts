import assert from "node:assert/strict";
import test from "node:test";
import { createKbPlayer, readSpot, spanishVoices, type KbPlayerState, type KbSpeaker } from "./kb-reader-player.ts";

/** Voz y reloj falsos: cada frase «suena» hasta que la prueba dice que acabó. */
function setup(lines = ["Una frase con bastante texto para medir.", "Otra frase con bastante texto para medir.", "La última frase con bastante texto."].map((say) => ({ say, kind: "text" }))) {
  let time = 0;
  let on: Parameters<KbSpeaker["speak"]>[1] | null = null;
  let timers: { run: () => void; at: number }[] = [];
  const said: string[] = [];
  const states: KbPlayerState[] = [];
  let finished = 0;
  const player = createKbPlayer({
    speaker: { speak: (text, handlers) => { said.push(text); on = handlers; }, stop: () => { on = null; } },
    onChange: (state) => states.push(state),
    onFinish: () => finished++,
    now: () => time,
    wait: (run, ms) => {
      const timer = { run, at: time + ms };
      timers.push(timer);
      return () => { timers = timers.filter((item) => item !== timer); };
    },
  });
  const pass = (ms: number) => {
    const until = time + ms;
    for (;;) {
      const [next] = timers.filter((timer) => timer.at <= until).sort((a, b) => a.at - b.at);
      if (!next) break;
      timers = timers.filter((timer) => timer !== next);
      time = next.at;
      next.run();
    }
    time = until;
  };
  const end = (ms = 3_000) => { const handlers = on; time += ms; handlers?.end(); };
  player.setLines(lines, 0);
  return { player, said, states, pass, end, speaking: () => on, finished: () => finished };
}

test("lee desde la primera frase y pasa sola a la siguiente", () => {
  const { player, said, pass, end } = setup();
  player.play();
  assert.deepEqual(player.state(), { at: 0, playing: true, word: null, problem: null });
  end();
  pass(1_000);
  assert.equal(player.state().at, 1);
  assert.equal(said.length, 2);
});

test("en pausa la frase se queda y al seguir se repite entera", () => {
  const { player, said, pass, end } = setup();
  player.play(1);
  player.pause();
  assert.deepEqual([player.state().at, player.state().playing], [1, false]);
  end();
  pass(5_000);
  assert.equal(player.state().at, 1);
  player.play();
  assert.equal(said[0], said[1]);
});

test("pausar entre dos frases no deja que la siguiente arranque", () => {
  const { player, said, pass, end } = setup();
  player.play();
  end();
  player.pause();
  pass(5_000);
  assert.equal(said.length, 1);
});

test("lo que llegue tarde de una frase anterior no cuenta", () => {
  const { player, pass, speaking } = setup();
  player.play();
  const old = speaking()!;
  player.go(2);
  old.end();
  old.fail();
  old.word(3);
  pass(1_000);
  assert.deepEqual(player.state(), { at: 2, playing: true, word: null, problem: null });
});

test("ir a otra frase en pausa no empieza a leer, y no se sale del documento", () => {
  const { player, said } = setup();
  player.go(99);
  assert.equal(player.state().at, 2);
  player.go(-5);
  assert.equal(player.state().at, 0);
  assert.equal(said.length, 0);
});

test("al acabar la última frase se para y avisa una vez", () => {
  const { player, pass, end, finished } = setup();
  player.play(2);
  end();
  pass(1_000);
  assert.equal(player.state().playing, false);
  assert.equal(finished(), 1);
});

test("cerrado el lector, un aviso tardío no lo hace sonar", () => {
  const { player, said } = setup();
  player.dispose();
  player.play();
  assert.equal(said.length, 0);
  player.setLines([{ say: "Otra vez abierto con texto nuevo.", kind: "text" }], 0);
  player.play();
  assert.equal(said.length, 1);
});

test("marca la palabra que suena", () => {
  const { player, speaking } = setup();
  player.play();
  speaking()!.word(4);
  assert.equal(player.state().word, 4);
});

test("si las frases acaban sin tiempo de sonar, se para en la primera y lo dice", () => {
  const { player, end } = setup();
  player.play();
  end(80);
  assert.deepEqual(player.state(), { at: 0, playing: false, word: null, problem: "silent" });
});

test("si la voz falla o nunca arranca, se para y lo dice", () => {
  const first = setup();
  first.player.play();
  first.speaking()!.fail();
  assert.equal(first.player.state().problem, "failed");
  const second = setup();
  second.player.play();
  second.pass(60_000);
  assert.deepEqual([second.player.state().playing, second.player.state().problem], [false, "failed"]);
});

test("una figura sin descripción se enseña un momento sin usar la voz", () => {
  const { player, said, pass } = setup([{ say: "  ", kind: "figure" }, { say: "Después de la figura viene esto.", kind: "text" }]);
  player.play();
  assert.equal(said.length, 0);
  pass(1_000);
  assert.equal(player.state().at, 0);
  pass(5_000);
  assert.equal(said.length, 1);
});

test("las voces en español van con la más natural primero, y las novedosas al final", () => {
  const voice = (name: string, lang: string, localService = true) => ({ name, lang, voiceURI: `x.${name}`, localService });
  const sorted = spanishVoices([voice("Eddy (español (México))", "es-MX"), voice("Samantha", "en-US"), voice("Google español", "es-ES", false), voice("Mónica", "es-ES"), voice("Paulina", "es_MX"), voice("Mónica (mejorada)", "es-ES")]);
  assert.deepEqual(sorted.map((item) => item.name), ["Mónica (mejorada)", "Paulina", "Mónica", "Google español", "Eddy (español (México))"]);
  assert.deepEqual(spanishVoices([voice("Samantha", "en-US")]), []);
});

test("el punto guardado se lee solo si está entero", () => {
  assert.deepEqual(readSpot('{"doc":"a","at":4,"text":"Hola."}'), { doc: "a", at: 4, text: "Hola." });
  for (const bad of [null, "", "{", "null", "[]", '{"doc":"a"}', '{"doc":"a","at":"4","text":"x"}']) assert.equal(readSpot(bad), null);
});
