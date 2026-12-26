import assert from "node:assert/strict";
import test from "node:test";
import { AGENTS } from "./ai-agents.ts";
import { ANSWER_DONE, answerProblem, chartBlocks, createAnswerReader, dropRepeatedCharts, promisedCharts, promisedChartsPrompt, providerProblem, requestProblem, SLOW_MS, STUCK_MS, waitingStatus, mayStillBeAnswered } from "./assistant-answer.ts";
import { DATASETS, parseChartBlock, type Viewer } from "./assistant-datasets.ts";
import { TEMPLATES } from "./assistant-templates.ts";

const owner: Viewer = { role: "OWNER", permissions: null };
const contentOnly: Viewer = { role: "MEMBER", permissions: { crm: false, content: true, kb: false } };
const prompt = (id: string) => TEMPLATES.find((t) => t.id === id)!.prompt;
const charts = (text: string) => [...text.matchAll(/```chart\n([\s\S]*?)\n```/g)].map((m) => parseChartBlock(m[1])?.dataset);

test("la plantilla de ventas trae sus dos gráficos aunque el modelo no escriba ninguno", () => {
  // Las dos respuestas reales del fallo eran solo texto: 0 bloques.
  const ids = promisedCharts(`  ${prompt("ventas-estado")}\n`, owner, null);
  assert.deepEqual(charts(chartBlocks(ids) + "**Evolución de ventas por mes**\n- jul: $0"), ["ventas_mes", "tasa_cierre"]);
});

test("toda plantilla que pide ver algo en números lo trae garantizado, también con su agente", () => {
  for (const t of TEMPLATES) {
    if (/gráfico|porcentaje|evolución|muéstra|muéstrame/i.test(t.prompt)) assert.ok(t.charts?.length, `${t.id} lo promete y no lo declara`);
    assert.deepEqual(promisedCharts(t.prompt, owner, null), [...(t.charts ?? [])], t.id);
    assert.deepEqual(promisedCharts(t.prompt, owner, t.agent), [...(t.charts ?? [])], `${t.id} con su agente`);
    for (const id of t.charts ?? []) assert.equal(DATASETS[id].module, t.module, `${t.id}: ${id}`);
  }
});

test("una plantilla no enseña lo que la persona o el agente no ven", () => {
  assert.deepEqual(promisedCharts(prompt("ventas-estado"), contentOnly, null), []);
  assert.deepEqual(promisedCharts(prompt("ventas-estado"), owner, "contenido"), []);
  assert.deepEqual(promisedCharts("¿Cómo van las ventas?", owner, null), [], "solo la plantilla tal cual");
  assert.equal(promisedChartsPrompt([]), "");
  assert.match(promisedChartsPrompt(["ventas_mes"]), /Ventas ganadas por mes/);
});

test("un gráfico repetido se ve una vez y lo demás queda igual", () => {
  const base = chartBlocks(["ventas_mes"]);
  assert.deepEqual(charts(dropRepeatedCharts(`${base}Texto\n\n\`\`\`chart\n{"dataset":"ventas_mes","tipo":"barras"}\n\`\`\`\n\nFin\n\n${chartBlocks(["tasa_cierre"])}`)), ["ventas_mes", "tasa_cierre"]);
  const other = "Hola\n\n```js\nconst a = 1\n```\n";
  assert.equal(dropRepeatedCharts(other), other);
  assert.match(dropRepeatedCharts("```chart\n{roto\n```"), /roto/, "uno roto se queda para dar su aviso");
});

test("las señales se separan del texto aunque lleguen partidas letra a letra", () => {
  const wire = `\x1bPHola **mundo**${answerProblem("Se cortó.")}${ANSWER_DONE}`;
  for (const size of [1, 2, 3, wire.length]) {
    const reader = createAnswerReader();
    let text = "";
    let account: string | undefined;
    for (let i = 0; i < wire.length; i += size) {
      const out = reader.push(wire.slice(i, i + size));
      text += out.text;
      account ??= out.account;
    }
    assert.deepEqual([text, account, reader.problem(), reader.done()], ["Hola **mundo**", "P", "Se cortó.", true], `trozos de ${size}`);
  }
  const cut = createAnswerReader();
  cut.push("\x1bPa medias");
  assert.equal(cut.done(), false);
  assert.equal(cut.problem(), null);
});

test("los avisos dicen qué pasó y qué hacer, sin códigos", () => {
  for (const s of [400, 401, 402, 403, 404, 408, 429, 500, 503]) {
    assert.doesNotMatch(providerProblem(s, "OpenRouter"), /\d{3}|HTTP|API/, String(s));
    assert.doesNotMatch(requestProblem(s), /\d{3}|HTTP|API/, String(s));
  }
  assert.match(providerProblem(429, "NVIDIA", 30), /Espera 30 segundos/);
  assert.match(providerProblem(429, "NVIDIA", 120), /Espera 2 min/);
  assert.match(requestProblem(), /internet/);
});

test("la espera dice lo que se sabe y avisa cuando tarda", () => {
  const at = (elapsedMs: number, connected = false) => waitingStatus({ elapsedMs, connected, opening: AGENTS[0].frases[0] });
  assert.equal(at(0).text, "Déjame revisar la agenda");
  assert.equal(waitingStatus({ elapsedMs: 0, connected: false }).text, "Leyendo tus datos");
  assert.equal(at(5_000).text, "Esperando al modelo");
  assert.equal(at(5_000, true).text, "Preparando la respuesta");
  for (const connected of [true, false]) {
    assert.match(at(SLOW_MS, connected).text, /tardando/);
    assert.match(at(STUCK_MS, connected).hint ?? "", /otro modelo/);
  }
});

test("una pregunta recién hecha en otra pantalla no se da por perdida", () => {
  const asked = "2026-12-25T10:00:00.000Z";
  const at = new Date(asked).getTime();
  assert.equal(mayStillBeAnswered(asked, at + 30_000), true);
  assert.equal(mayStillBeAnswered(asked, at + 180_000), false);
});
