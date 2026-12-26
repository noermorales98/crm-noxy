/** Fallo junto al botón que lo provocó; el lector de pantalla lo anuncia. */
export default function FormError({ children }: { children: string }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2.5 text-sm text-danger">
      {children}
    </p>
  );
}
