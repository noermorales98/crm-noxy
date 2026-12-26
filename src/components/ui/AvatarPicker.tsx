"use client";

import { USER_AVATARS } from "@/src/lib/user-avatar";
import { UserAvatarDrawing } from "./UserAvatar";

/** Cuadrícula de avatares para elegir uno (grupo de radios). `null` es «sin avatar». */
export function AvatarPicker({ value, onPick, disabled = false }: { value: string | null; onPick: (id: string | null) => void; disabled?: boolean }) {
  return (
    <div className="grid gap-3">
      <div role="radiogroup" aria-label="Avatares" className="grid grid-cols-4 gap-3 sm:grid-cols-6">
        {USER_AVATARS.map((a, i) => {
          const chosen = value === a.id;
          return (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={chosen}
              aria-label={`Avatar ${i + 1}`}
              disabled={disabled}
              onClick={() => onPick(a.id)}
              className={`relative aspect-square w-full rounded-full transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:opacity-60 motion-reduce:transition-none ${
                chosen ? "ring-[3px] ring-action-primary ring-offset-2 ring-offset-surface-elevated" : "ring-1 ring-line"
              }`}
            >
              <span className="block size-full overflow-hidden rounded-full">
                <UserAvatarDrawing a={a} />
              </span>
            </button>
          );
        })}
      </div>
      {value !== null && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onPick(null)}
          className="min-h-11 justify-self-start rounded-lg px-3 text-sm font-medium text-text-secondary-strong hover:bg-nav-hover lg:min-h-10"
        >
          Quitar avatar
        </button>
      )}
    </div>
  );
}
