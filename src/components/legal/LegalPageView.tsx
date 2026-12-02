import Link from "next/link";
import { LEGAL_UPDATED_AT, type LegalPage } from "@/src/lib/social/legal-content";

export function LegalPageView({ page }: { page: LegalPage }) {
  return (
    <div className="min-h-dvh bg-surface-app text-text-primary">
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <p className="text-sm text-text-secondary">
          <Link href="/" className="hover:text-text-primary">Noxy Digital</Link>
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">{page.title}</h1>
        <p className="mt-1 text-sm text-text-secondary">Última actualización: {LEGAL_UPDATED_AT}</p>
        <p role="note" className="mt-4 rounded-lg border border-line bg-surface-panel px-4 py-3 text-sm text-text-secondary-strong">{page.notice}</p>
        <p className="mt-6 leading-relaxed">{page.intro}</p>
        {page.sections.map((s) => (
          <section key={s.title} className="mt-8">
            <h2 className="text-lg font-semibold">{s.title}</h2>
            {s.body.map((p, i) => (
              <p key={i} className="mt-2 leading-relaxed text-text-secondary-strong">{p}</p>
            ))}
          </section>
        ))}
        <nav aria-label="Información legal" className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-6 text-sm text-text-secondary">
          <Link href="/privacidad" className="hover:text-text-primary">Privacidad</Link>
          <Link href="/terminos" className="hover:text-text-primary">Términos</Link>
          <Link href="/eliminacion-de-datos" className="hover:text-text-primary">Eliminación de datos</Link>
        </nav>
      </main>
    </div>
  );
}
