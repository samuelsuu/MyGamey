import { format, formatDistanceToNowStrict } from "date-fns";

export function formatScore(n: number): string {
  return new Intl.NumberFormat("en-US").format(Math.round(n));
}

export function formatPin(pin: string): string {
  return pin.length === 6 ? `${pin.slice(0, 3)} ${pin.slice(3)}` : pin;
}

export function formatDate(value: string | Date | null | undefined, pattern = "d MMM yyyy, HH:mm"): string {
  if (!value) return "—";
  return format(typeof value === "string" ? new Date(value) : value, pattern);
}

export function timeAgo(value: string | Date | null | undefined): string {
  if (!value) return "—";
  return `${formatDistanceToNowStrict(typeof value === "string" ? new Date(value) : value)} ago`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return Array.from(parts[0]).slice(0, 2).join("").toUpperCase();
  return (Array.from(parts[0])[0] + Array.from(parts[parts.length - 1])[0]).toUpperCase();
}
