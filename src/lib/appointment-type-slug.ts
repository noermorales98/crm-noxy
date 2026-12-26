import { prisma } from "@/src/lib/db";

export const SLUG_TAKEN = "Esa dirección ya la usa otro tipo de cita.";

/** La página pública busca la dirección en todas las marcas: repetida, el enlace de una abriría la agenda de otra. */
export async function slugTaken(slug: string, exceptId?: string): Promise<boolean> {
  return (await prisma.appointmentType.count({ where: { OR: [{ slug }, { id: slug }], ...(exceptId ? { NOT: { id: exceptId } } : {}) } })) > 0;
}
