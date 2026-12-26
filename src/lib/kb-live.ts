/**
 * Lo que no está en la papelera. Toda lectura de páginas de Docs lo pide: `where: { ...KB_LIVE, … }`.
 * `kb-trash-contract.test.ts` falla si una consulta nueva se lo olvida.
 */
export const KB_LIVE = { deletedAt: null } as const;
