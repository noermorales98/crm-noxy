"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, Menu01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import NotificationsMenu from "@/src/components/NotificationsMenu";
import { useOptionalMobileChrome } from "@/src/context/MobileChromeContext";
import { useGlobalSearch } from "@/src/context/SearchContext";
import { useSession } from "next-auth/react";
import { hasPermission } from "@/src/lib/permissions";
import { sectionTitleFor } from "@/src/lib/crm-navigation";

const BUTTON =
  "flex size-11 shrink-0 items-center justify-center rounded-full text-text-secondary-strong outline-none transition-colors hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus";

/** Barra superior fija del móvil: menú, nombre de la pantalla, búsqueda y notificaciones. En escritorio no existe. */
export default function MobileTopBar() {
  const pathname = usePathname() ?? "/";
  const mobileChrome = useOptionalMobileChrome();
  const { openSearch } = useGlobalSearch();
  const { data: session } = useSession();
  const canAsk = hasPermission(session?.role, session?.permissions, "assistant");
  const [notifOpen, setNotifOpen] = useState(false);
  // En un detalle, «volver» y su título ocupan el sitio del menú, el logo y la sección: una sola barra, sin repetir.
  const detail = mobileChrome?.detailHeader ?? null;

  return (
    <header className="fixed inset-x-0 top-0 z-[55] box-content flex h-14 items-center gap-1 border-b border-line bg-surface-sidebar px-2 pt-[env(safe-area-inset-top)] lg:hidden">
      {detail ? (
        <>
          <Link href={detail.backHref} aria-label={`Volver a ${detail.backLabel}`} title={detail.backLabel} className={BUTTON}>
            <HugeiconsIcon icon={ArrowLeft01Icon} size={20} aria-hidden="true" />
          </Link>
          {/* Un título largo de detalle cabe en dos líneas dentro de la barra, en lugar de cortarse con «…». */}
          <p className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold leading-tight text-text-primary" title={detail.title}>
            {detail.title}
          </p>
        </>
      ) : (
        <>
          <button type="button" aria-label="Abrir menú" aria-haspopup="dialog" onClick={() => mobileChrome?.openMobileSidebar()} className={BUTTON}>
            <HugeiconsIcon icon={Menu01Icon} size={20} aria-hidden="true" />
          </button>
          <Link href="/" aria-label="Noxy, ir a Inicio" className="flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/Isotipo_Azul.svg" alt="" width={24} height={18} className="h-[18px] w-6" />
          </Link>
          <p className="min-w-0 flex-1 truncate text-base font-semibold text-text-primary">{sectionTitleFor(pathname)}</p>
        </>
      )}
      <button type="button" aria-label={canAsk ? "Buscar o preguntar" : "Buscar"} onClick={openSearch} className={BUTTON}>
        <HugeiconsIcon icon={Search01Icon} size={19} aria-hidden="true" />
      </button>
      <NotificationsMenu open={notifOpen} onOpenChange={setNotifOpen} placement="below" />
    </header>
  );
}
