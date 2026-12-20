/** «[» y «]» pasan a la vista anterior y a la siguiente, dando la vuelta en los extremos (F33). Null: no hay nada que hacer. */
export function stepView(ids: string[], activeId: string, key: string): string | null {
  if (key !== "[" && key !== "]") return null;
  const at = ids.indexOf(activeId);
  if (ids.length < 2 || at < 0) return null;
  const to = (at + (key === "]" ? 1 : -1) + ids.length) % ids.length;
  return ids[to];
}
