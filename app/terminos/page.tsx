import type { Metadata } from "next";
import { LegalPageView } from "@/src/components/legal/LegalPageView";
import { LEGAL_PAGES } from "@/src/lib/social/legal-content";

export const metadata: Metadata = { title: "Términos de servicio · Noxy Digital" };

export default function Page() {
  return <LegalPageView page={LEGAL_PAGES.terminos} />;
}
