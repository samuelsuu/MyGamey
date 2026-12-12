"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useSettingsStore } from "@/stores/settings-store";
import { cn } from "@/utils/cn";

export function SoundToggle({ className, dark = false }: { className?: string; dark?: boolean }) {
  const { muted, toggleMuted } = useSettingsStore();
  // Persisted preference is only known on the client; render "unmuted" on the server.
  const mounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
  const isMuted = mounted && muted;
  return (
    <button
      type="button"
      onClick={toggleMuted}
      aria-pressed={isMuted}
      aria-label={isMuted ? "Unmute sound effects" : "Mute sound effects"}
      className={cn(
        "grid h-10 w-10 place-items-center rounded-xl transition-colors",
        dark ? "bg-white/10 text-white hover:bg-white/20" : "bg-ink/5 text-ink hover:bg-ink/10",
        className,
      )}
    >
      {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
    </button>
  );
}
