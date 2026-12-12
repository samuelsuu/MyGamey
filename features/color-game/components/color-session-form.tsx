"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Heart, Rocket, Timer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/feedback";
import { Field, Input, Switch } from "@/components/ui/form";
import { apiFetch } from "@/lib/http";
import type { ColorMode } from "@/lib/scoring";
import { cn } from "@/utils/cn";
import { MODE_INFO } from "../engine";
import { ModeArt } from "./mode-art";

const formSchema = z.object({
  mode: z.enum(["reaction", "memory", "reverse"]),
  duration_seconds: z.number().int().min(30, "At least 30 seconds").max(600, "At most 10 minutes"),
  lives: z.number().int().min(1).max(10),
  title: z.string().trim().max(120, "Keep it under 120 characters"),
  eventName: z.string().trim().max(80, "Keep it under 80 characters"),
  allow_late_join: z.boolean(),
});
type FormValues = z.infer<typeof formSchema>;

const DURATIONS = [
  { label: "1 min", value: 60 },
  { label: "90 sec", value: 90 },
  { label: "2 min", value: 120 },
  { label: "3 min", value: 180 },
  { label: "5 min", value: 300 },
];

const MODES: ColorMode[] = ["reaction", "memory", "reverse"];

/** Host setup for a Pick the Color competition → creates the session and opens its lobby. */
export function ColorSessionForm({ initialMode }: { initialMode: ColorMode }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { mode: initialMode, duration_seconds: 90, lives: 3, title: "", eventName: "", allow_late_join: true },
  });
  const mode = useWatch({ control, name: "mode" });
  const duration = useWatch({ control, name: "duration_seconds" });
  const lives = useWatch({ control, name: "lives" });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      const { sessionId } = await apiFetch<{ sessionId: string }>("/api/host/sessions", {
        method: "POST",
        body: JSON.stringify({
          gameType: "color",
          title: values.title || undefined,
          eventName: values.eventName || undefined,
          settings: {
            mode: values.mode,
            duration_seconds: values.duration_seconds,
            lives: values.lives,
            allow_late_join: values.allow_late_join,
          },
        }),
      });
      router.push(`/host/sessions/${sessionId}`);
    } catch (e) {
      setServerError(e instanceof Error ? e.message : "Couldn't create the game.");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-8" noValidate>
      <fieldset>
        <legend className="mb-3 font-display text-xl font-bold">1. Choose a mode</legend>
        <div className="grid gap-4 md:grid-cols-3" role="radiogroup" aria-label="Game mode">
          {MODES.map((m) => {
            const selected = mode === m;
            return (
              <label
                key={m}
                className={cn(
                  "flex cursor-pointer flex-col gap-3 rounded-[1.5rem] border-2 p-5 transition-all",
                  selected ? "border-ink bg-sun/40 shadow-pop-sm" : "border-ink/15 bg-paper hover:border-ink/40",
                )}
              >
                <input type="radio" value={m} className="sr-only" {...register("mode")} />
                <ModeArt mode={m} className="w-16" />
                <span className="font-display text-lg font-extrabold">{MODE_INFO[m].title}</span>
                <span className="text-sm text-muted">{MODE_INFO[m].howTo}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <Card className="space-y-6">
        <h2 className="font-display text-xl font-bold">2. Rules</h2>
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Timer className="h-4 w-4" aria-hidden /> Round length
          </p>
          <div className="flex flex-wrap gap-2">
            {DURATIONS.map((d) => (
              <button
                key={d.value}
                type="button"
                aria-pressed={duration === d.value}
                onClick={() => setValue("duration_seconds", d.value, { shouldValidate: true })}
                className={cn(
                  "h-10 rounded-xl border-2 px-4 text-sm font-semibold",
                  duration === d.value ? "border-ink bg-ink text-white" : "border-ink/15 bg-white hover:border-ink/40",
                )}
              >
                {d.label}
              </button>
            ))}
            <label className="flex items-center gap-2 text-sm">
              <span className="sr-only">Custom seconds</span>
              <Input
                type="number"
                min={30}
                max={600}
                className="h-10 w-24"
                aria-invalid={Boolean(errors.duration_seconds)}
                {...register("duration_seconds", { valueAsNumber: true })}
              />
              sec
            </label>
          </div>
          {errors.duration_seconds ? <p className="mt-1 text-sm font-medium text-berry">{errors.duration_seconds.message}</p> : null}
        </div>

        <div>
          <label htmlFor="lives" className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Heart className="h-4 w-4" aria-hidden /> Lives per player: <span className="font-display text-lg">{lives}</span>
          </label>
          <input id="lives" type="range" min={1} max={10} step={1} className="w-full max-w-sm accent-harvest" {...register("lives", { valueAsNumber: true })} />
        </div>

        <div className="flex items-center justify-between gap-4 rounded-2xl bg-cream px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Allow late joiners</p>
            <p className="text-xs text-muted">Players can still join after you press start.</p>
          </div>
          <Controller
            control={control}
            name="allow_late_join"
            render={({ field }) => <Switch checked={field.value} onChange={field.onChange} label="Allow late joiners" />}
          />
        </div>
      </Card>

      <Card className="space-y-5">
        <h2 className="font-display text-xl font-bold">3. Details (optional)</h2>
        <div className="grid gap-5 md:grid-cols-2">
          <Field label="Game title" htmlFor="title" error={errors.title?.message} hint="Shown on the big screen. Defaults to “Pick the Color”.">
            <Input id="title" placeholder="Friday Night Colour Clash" aria-invalid={Boolean(errors.title)} {...register("title")} />
          </Field>
          <Field label="Event name" htmlFor="eventName" error={errors.eventName?.message} hint="Used to filter leaderboards by event.">
            <Input id="eventName" placeholder="Harvest Youth Night 2026" aria-invalid={Boolean(errors.eventName)} {...register("eventName")} />
          </Field>
        </div>
      </Card>

      {serverError ? <Notice tone="error">{serverError}</Notice> : null}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button type="submit" size="lg" loading={isSubmitting}>
          <Rocket className="h-5 w-5" aria-hidden /> Open lobby
        </Button>
      </div>
    </form>
  );
}
