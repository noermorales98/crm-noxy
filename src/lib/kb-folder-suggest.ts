import { foldText } from "./vault-ui.ts";

/**
 * Qué carpeta le va a un documento. Reglas y parecido de palabras, sin IA: es inmediato, el texto no sale del CRM y
 * siempre se puede decir por qué. Ante la duda no propone nada: se queda en el inicio.
 */
export type SuggestInput = { title: string; content: string };
export type SuggestFolder = { id: string; title: string };
export type SuggestDoc = { id: string; title: string; excerpt: string; parentId: string | null };
export type SuggestClient = { id: string; name: string };
export type SuggestLink = { pageId: string; clientId: string };
export type SuggestLibrary = { folders: readonly SuggestFolder[]; docs: readonly SuggestDoc[]; clients: readonly SuggestClient[]; links: readonly SuggestLink[] };
export type FolderSuggestion = { folderId: string; reason: string };

/** Lo que se lee de cada texto: el principio dice de qué trata. */
const READ_CHARS = 6000;
const MIN_SHARED = 3;
const MIN_SCORE = 0.16;
/** Cuánto tiene que ganar la primera carpeta a la segunda para no ser casualidad. */
const CLEAR_LEAD = 1.25;

const STOP = new Set(
  "ademas ahora algo algun alguna algunas algunos alli ante antes aqui asi aun aunque bien cada casi como con contra cosa cosas cual cuales cuando cuanto debe deben del desde donde dos durante ella ellas ellos ese esa eso esos esas esta estaba estan estar estas este esto estos fue fueron gran hace hacen hacer hacia han hasta hay hoy las les los luego mas menos mientras mismo misma mucho muchos muy nada nos nosotros nuestra nuestro nueva nuevo nunca otra otras otro otros para parte pero poco por porque puede pueden pues que quien quienes segun ser sera ser si sido siempre sin sobre solo son sus tal tambien tan tanto tener tiene tienen toda todas todo todos tras tres una unas uno unos usar usted van vez veces with the and for that this from are was you your documento documentos pagina paginas nota notas titulo http https www com".split(" "),
);

const words = (text: string): string[] =>
  foldText(text)
    .split(/[^a-z0-9ñ]+/)
    // El plural sencillo cuenta como la misma palabra.
    .map((word) => (word.length > 4 && word.endsWith("s") ? word.slice(0, -1) : word))
    .filter((word) => word.length > 3 && !STOP.has(word) && !/^\d+$/.test(word));

/** Enlaces entre palabras: «Campañas de redes» y «Campaña en redes» nombran lo mismo. */
const JOINERS = new Set("de del la las el los y e en para por con".split(" "));
/** El nombre completo de algo: también lo corto y los números, que distinguen «Plan 2026» de «Plan 2025». */
const nameWords = (text: string): string[] =>
  foldText(text)
    .split(/[^a-z0-9ñ]+/)
    .filter((word) => word && !JOINERS.has(word))
    .map((word) => (word.length > 4 && word.endsWith("s") ? word.slice(0, -1) : word));

const plain = (text: string) => ` ${foldText(text).replace(/[^a-z0-9ñ]+/g, " ").trim()} `;
const times = (haystack: string, needle: string) => haystack.split(needle).length - 1;

/** El único cliente del que habla el texto; «tie» si hay varios y ninguno destaca. */
function namedClient(input: SuggestInput, clients: readonly SuggestClient[]): { client: SuggestClient; inTitle: boolean } | "tie" | null {
  const title = plain(input.title);
  const body = plain(input.content.slice(0, READ_CHARS));
  let named = clients
    .map((client) => ({ client, name: plain(client.name) }))
    .filter(({ name }) => name.trim().length >= 3)
    .map((entry) => ({ ...entry, inTitle: title.includes(entry.name), count: times(body, entry.name) }))
    .filter(({ inTitle, count }) => inTitle || count > 0);
  // «Clínica Aurora Norte» también contiene «Clínica Aurora»: cuenta el nombre completo.
  named = named.filter((a) => !named.some((b) => b !== a && b.name.length > a.name.length && b.name.includes(a.name) && a.count <= b.count));
  if (named.length === 0) return null;
  const titled = named.filter(({ inTitle }) => inTitle);
  if (titled.length === 1) return titled[0];
  if (titled.length > 1) return "tie";
  if (named.length === 1) return named[0];
  const [first, second] = [...named].sort((a, b) => b.count - a.count);
  return first.count >= second.count * 3 ? first : "tie";
}

function clientFolder(client: SuggestClient, { folders, docs, links }: SuggestLibrary): FolderSuggestion | null {
  const name = plain(client.name);
  const exact = folders.filter((folder) => plain(folder.title) === name);
  const named = exact.length > 0 ? exact : folders.filter((folder) => plain(folder.title).includes(name));
  if (named.length === 1) return { folderId: named[0].id, reason: "" };
  if (named.length > 1) return null;

  const linked = new Set(links.filter((link) => link.clientId === client.id).map((link) => link.pageId));
  const linkedFolders = folders.filter((folder) => linked.has(folder.id));
  if (linkedFolders.length === 1) return { folderId: linkedFolders[0].id, reason: ", y esa carpeta está relacionada con ese cliente" };

  const homes = new Map<string, number>();
  let total = 0;
  for (const doc of docs) {
    if (!linked.has(doc.id)) continue;
    total++;
    if (doc.parentId) homes.set(doc.parentId, (homes.get(doc.parentId) ?? 0) + 1);
  }
  const [home] = [...homes].sort((a, b) => b[1] - a[1]);
  return home && home[1] >= 2 && home[1] > total / 2 && folders.some((folder) => folder.id === home[0])
    ? { folderId: home[0], reason: `, y ahí hay ${home[1]} documentos de ese cliente` }
    : null;
}

/** La carpeta cuyo nombre entero está en el título del documento: «Factura de la luz» va a «Facturas». */
function titledFolder(input: SuggestInput, folders: readonly SuggestFolder[]): FolderSuggestion | null {
  const mine = new Set(nameWords(input.title));
  const named = folders
    // Un nombre sin ninguna palabra con tema («Notas», «2026») no dice de qué trata.
    .filter((folder) => words(folder.title).length > 0)
    .map((folder) => ({ folder, name: new Set(nameWords(folder.title)) }))
    .filter(({ name }) => [...name].every((word) => mine.has(word)));
  // Gana la más concreta; si ninguna contiene a las demás, no está claro.
  const best = named.filter((a) => named.every((b) => a === b || (a.name.size > b.name.size && [...b.name].every((word) => a.name.has(word)))));
  return best.length === 1 ? { folderId: best[0].folder.id, reason: `El título nombra la carpeta «${best[0].folder.title}».` } : null;
}

type Bag = Map<string, number>;
function addWords(bag: Bag, text: string, weight: number) {
  for (const word of words(text)) bag.set(word, (bag.get(word) ?? 0) + weight);
}

function similarFolder(input: SuggestInput, { folders, docs }: SuggestLibrary): FolderSuggestion | null {
  const mine: Bag = new Map();
  addWords(mine, input.title, 3);
  addWords(mine, input.content.slice(0, READ_CHARS), 1);

  const bags = new Map<string, Bag>(folders.map((folder) => [folder.id, new Map()]));
  const sizes = new Map<string, number>();
  for (const folder of folders) addWords(bags.get(folder.id)!, folder.title, 4);
  for (const doc of docs) {
    const bag = doc.parentId ? bags.get(doc.parentId) : undefined;
    if (!bag || !doc.parentId) continue;
    sizes.set(doc.parentId, (sizes.get(doc.parentId) ?? 0) + 1);
    addWords(bag, doc.title, 3);
    addWords(bag, doc.excerpt, 1);
  }

  const spread = new Map<string, number>();
  for (const bag of bags.values()) for (const word of bag.keys()) spread.set(word, (spread.get(word) ?? 0) + 1);
  // Una palabra que está en todas las carpetas no dice nada.
  const weigh = (bag: Bag) => new Map([...bag].map(([word, count]) => [word, (1 + Math.log(count)) * Math.log((folders.length + 1) / (spread.get(word) ?? folders.length + 1) + 0.1)] as const).filter(([, value]) => value > 0));
  const size = (bag: Bag) => Math.sqrt([...bag.values()].reduce((sum, value) => sum + value * value, 0));
  const own = weigh(mine);
  const ownSize = size(own);
  if (ownSize === 0) return null;

  const scored = folders
    .map((folder) => {
      const theirs = weigh(bags.get(folder.id)!);
      const shared = [...own].filter(([word]) => theirs.has(word)).map(([word, value]) => ({ word, value: value * theirs.get(word)! })).sort((a, b) => b.value - a.value);
      const total = size(theirs);
      return { folder, shared, score: total === 0 ? 0 : shared.reduce((sum, { value }) => sum + value, 0) / (ownSize * total) };
    })
    .sort((a, b) => b.score - a.score);
  const [best, next] = scored;
  if (!best || best.shared.length < MIN_SHARED || best.score < MIN_SCORE) return null;
  if (next && next.score * CLEAR_LEAD > best.score) return null;
  const count = sizes.get(best.folder.id) ?? 0;
  const about = best.shared.slice(0, 3).map(({ word }) => word).join(", ");
  return { folderId: best.folder.id, reason: count > 0 ? `Se parece a lo que hay en esa carpeta: ${about}.` : `El nombre de la carpeta coincide con el tema: ${about}.` };
}

export function suggestFolder(input: SuggestInput, library: SuggestLibrary): FolderSuggestion | null {
  if (library.folders.length === 0) return null;
  const named = namedClient(input, library.clients);
  if (named === "tie") return null;
  if (named) {
    const found = clientFolder(named.client, library);
    if (found) return { folderId: found.folderId, reason: `Nombra a «${named.client.name}»${named.inTitle ? " en el título" : ""}${found.reason}.` };
  }
  return titledFolder(input, library.folders) ?? similarFolder(input, library);
}
