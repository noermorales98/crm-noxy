export type KbRevisionListItem = { id: string; title: string; createdAt: string; authorName: string | null; isPublished: boolean; preview: string };
export type KbRevisionGroup = { latest: KbRevisionListItem; older: KbRevisionListItem[] };

const SESSION_MS = 30 * 60 * 1000;

/**
 * El guardado solo crea una versión cada pocos segundos. Aquí se juntan las de una misma persona separadas
 * por menos de media hora: una sesión de escritura es una sola línea del historial, y las de en medio se despliegan.
 */
export function groupKbRevisions(revisions: readonly KbRevisionListItem[]): KbRevisionGroup[] {
  const groups: KbRevisionGroup[] = [];
  for (const revision of revisions) {
    const group = groups[groups.length - 1];
    const previous = group ? group.older[group.older.length - 1] ?? group.latest : null;
    const near = previous && Math.abs(new Date(previous.createdAt).getTime() - new Date(revision.createdAt).getTime()) <= SESSION_MS;
    if (group && near && previous.authorName === revision.authorName) group.older.push(revision);
    else groups.push({ latest: revision, older: [] });
  }
  return groups;
}
