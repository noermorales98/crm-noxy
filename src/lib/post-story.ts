// Explicación en palabras sencillas de cómo le fue a una publicación, pensada para que la entienda el cliente. Pura.
export type PostNumbers = { views: number | null; reach: number | null; likes?: number | null; comments?: number | null; shares?: number | null; saves?: number | null; engagementPct: number | null };

const nf = (n: number) => n.toLocaleString("es-MX");

export function explainPost(p: PostNumbers, averagePct: number | null): string[] {
  const out: string[] = [];
  if (p.reach != null && p.reach > 0) out.push(`Llegó a ${nf(p.reach)} ${p.reach === 1 ? "persona" : "personas"}${p.views != null && p.views > p.reach ? `, que lo vieron ${nf(p.views)} veces en total (algunas, más de una vez)` : ""}.`);
  else if (p.views != null) out.push(`Se vio ${nf(p.views)} ${p.views === 1 ? "vez" : "veces"}.`);
  if (p.engagementPct != null) {
    const per100 = Math.round(p.engagementPct * 10) / 10;
    let line = `De cada 100 personas que lo vieron, ${per100.toLocaleString("es-MX")} lo compartieron o guardaron`;
    if (averagePct != null && averagePct > 0) {
      const ratio = p.engagementPct / averagePct;
      line += ratio >= 1.15 ? ": por encima de lo normal en esta cuenta." : ratio <= 0.85 ? ": por debajo de lo normal en esta cuenta." : ": en la media de la cuenta.";
    } else line += ".";
    out.push(line);
  }
  const acts: string[] = [];
  if (p.shares) acts.push(`${nf(p.shares)} ${p.shares === 1 ? "lo envió" : "lo enviaron"} a alguien`);
  if (p.saves) acts.push(`${nf(p.saves)} ${p.saves === 1 ? "lo guardó" : "lo guardaron"} para después`);
  if (p.comments) acts.push(`${nf(p.comments)} ${p.comments === 1 ? "comentó" : "comentaron"}`);
  if (acts.length) out.push(`${acts.join(", ").replace(/, ([^,]*)$/, " y $1")}.`.replace(/^./, (c) => c.toUpperCase()));
  if (!out.length) out.push("Aún no hay cifras de esta publicación. Llegan con la próxima medición diaria o al completarlas a mano.");
  return out;
}
