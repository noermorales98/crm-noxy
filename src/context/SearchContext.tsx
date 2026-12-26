"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import SpotlightSearch from "@/src/components/SpotlightSearch";
import CreateHost, { type CreateRequest } from "@/src/components/spotlight/CreateHost";

type SearchContextValue = {
  openSearch: () => void;
  closeSearch: () => void;
};

const SearchContext = createContext<SearchContextValue | null>(null);

export function SearchProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState<CreateRequest | null>(null);

  const openSearch = useCallback(() => setOpen(true), []);
  const closeSearch = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        // Con otra ventana abierta no se abre: crear algo desde aquí pisaría lo que se está escribiendo en ella.
        if (!e.repeat && !document.querySelector('[aria-modal="true"]')) setOpen(true);
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, []);

  const value = useMemo(() => ({ openSearch, closeSearch }), [openSearch, closeSearch]);
  return (
    <SearchContext.Provider value={value}>
      {children}
      {/* Se monta al abrir: empieza siempre limpio. */}
      {open && <SpotlightSearch onClose={closeSearch} onCreate={setCreating} />}
      {creating && <CreateHost request={creating} onClose={() => setCreating(null)} />}
    </SearchContext.Provider>
  );
}

export function useGlobalSearch() {
  const ctx = useContext(SearchContext);
  if (!ctx) throw new Error("useGlobalSearch must be used within SearchProvider");
  return ctx;
}
