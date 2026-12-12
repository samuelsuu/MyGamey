"use client";

import { useId, useRef } from "react";
import { cn } from "@/utils/cn";

/**
 * Six-cell PIN entry backed by a single native input (numeric keypad on phones, paste
 * support, screen-reader friendly). The cells are purely visual.
 */
export function GamePinInput({
  value,
  onChange,
  onComplete,
  error,
  disabled,
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  error?: string | null;
  disabled?: boolean;
  autoFocus?: boolean;
}) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const digits = value.padEnd(6, " ").slice(0, 6).split("");

  return (
    <div className="w-full">
      <label htmlFor={id} className="sr-only">
        Game PIN
      </label>
      <div className="relative" onClick={() => inputRef.current?.focus()}>
        <input
          ref={inputRef}
          id={id}
          value={value}
          disabled={disabled}
          autoFocus={autoFocus}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={6}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, "").slice(0, 6);
            onChange(next);
            if (next.length === 6) onComplete?.(next);
          }}
          className="absolute inset-0 h-full w-full cursor-text opacity-0"
        />
        <div className="grid grid-cols-6 gap-2 sm:gap-3" aria-hidden>
          {digits.map((d, i) => {
            const active = i === Math.min(value.length, 5);
            return (
              <div
                key={i}
                className={cn(
                  "grid aspect-[4/5] place-items-center rounded-2xl border-2 bg-white font-display text-3xl font-extrabold text-ink transition-all sm:text-4xl",
                  error ? "border-berry" : active ? "border-ink shadow-pop-sm" : "border-ink/20",
                  d.trim() && "border-ink bg-sun/30",
                )}
              >
                {d.trim()}
              </div>
            );
          })}
        </div>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-3 text-center text-sm font-semibold text-berry">
          {error}
        </p>
      ) : null}
    </div>
  );
}
