"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/src/components/ui";

/** Vuelve a pedir el panel al servidor sin recargar toda la página. */
export default function AgencyRetry() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button variant="outline" loading={pending} onClick={() => start(() => router.refresh())}>
      Reintentar
    </Button>
  );
}
