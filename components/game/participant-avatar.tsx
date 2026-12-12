import type { CSSProperties } from "react";
import { cn } from "@/utils/cn";
import { applyMood, avatarTraits, type AvatarMood, type AvatarTraits } from "./avatar-traits";

const INK = "#17122B";
const sizes = { xs: "h-7 w-7", sm: "h-9 w-9", md: "h-12 w-12", lg: "h-16 w-16", xl: "h-28 w-28" } as const;

/**
 * Animated cartoon avatar generated from the participant's seed. Pure SVG + CSS animation
 * (bob, blink, sway) with a per-seed phase offset so a full lobby never moves in lockstep.
 * Animations are disabled automatically when the OS asks for reduced motion.
 */
export function ParticipantAvatar({
  name,
  seed,
  size = "md",
  className,
  dimmed,
  animated = true,
  mood,
}: {
  name: string;
  seed: number;
  size?: keyof typeof sizes;
  className?: string;
  dimmed?: boolean;
  animated?: boolean;
  mood?: AvatarMood;
}) {
  const traits = applyMood(avatarTraits(seed), mood);
  const phase = { animationDelay: `-${(Math.abs(seed) % 997) / 211}s` } as CSSProperties;
  const anim = animated && !dimmed;

  return (
    <span
      role="img"
      aria-label={`${name}'s avatar`}
      className={cn(
        "inline-block shrink-0 overflow-hidden rounded-full border-2 border-ink",
        sizes[size],
        dimmed && "opacity-45 grayscale",
        className,
      )}
      style={{ backgroundColor: traits.color.bg }}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
        <g className={anim ? "avatar-bob" : undefined} style={phase}>
          {traits.accessory === "headphones" ? <HeadphonesBand /> : null}
          <Body traits={traits} />
          {traits.cheeks ? (
            <g fill="#F25CA8" opacity={0.45}>
              <ellipse cx={30} cy={67} rx={6} ry={3.5} />
              <ellipse cx={70} cy={67} rx={6} ry={3.5} />
            </g>
          ) : null}
          <Eyes kind={traits.eyes} animated={anim} phase={phase} />
          <Mouth kind={traits.mouth} />
          <Accessory traits={traits} animated={anim} phase={phase} />
        </g>
      </svg>
    </span>
  );
}

function Body({ traits }: { traits: AvatarTraits }) {
  const common = { fill: traits.color.fill, stroke: INK, strokeWidth: 3.5 };
  if (traits.body === "round") return <circle cx={50} cy={62} r={33} {...common} />;
  if (traits.body === "squircle") return <rect x={18} y={30} width={64} height={64} rx={24} {...common} />;
  return <ellipse cx={50} cy={62} rx={31} ry={34} {...common} />;
}

const EYE_Y = 56;
const EYE_X = [38, 62] as const;

function Eye({ kind, x }: { kind: "dot" | "big" | "happy" | "sleepy"; x: number }) {
  if (kind === "dot")
    return (
      <g>
        <circle cx={x} cy={EYE_Y} r={5} fill={INK} />
        <circle cx={x + 1.8} cy={EYE_Y - 1.8} r={1.6} fill="#fff" />
      </g>
    );
  if (kind === "big")
    return (
      <g>
        <circle cx={x} cy={EYE_Y} r={8.5} fill="#fff" stroke={INK} strokeWidth={3} />
        <circle cx={x + 1.2} cy={EYE_Y + 1} r={4.2} fill={INK} />
        <circle cx={x + 2.6} cy={EYE_Y - 0.6} r={1.4} fill="#fff" />
      </g>
    );
  if (kind === "happy")
    return <path d={`M${x - 6} ${EYE_Y + 2} Q${x} ${EYE_Y - 6} ${x + 6} ${EYE_Y + 2}`} fill="none" stroke={INK} strokeWidth={3.5} strokeLinecap="round" />;
  return <path d={`M${x - 6} ${EYE_Y} Q${x} ${EYE_Y + 4} ${x + 6} ${EYE_Y}`} fill="none" stroke={INK} strokeWidth={3.5} strokeLinecap="round" />;
}

function Eyes({ kind, animated, phase }: { kind: AvatarTraits["eyes"]; animated: boolean; phase: CSSProperties }) {
  const blinkable = kind === "dots" || kind === "big";
  const left = kind === "dots" || kind === "wink" ? "dot" : kind === "big" ? "big" : kind === "happy" ? "happy" : "sleepy";
  const right = kind === "wink" ? "happy" : left;
  return (
    <g className={animated && blinkable ? "avatar-blink" : undefined} style={phase}>
      <Eye kind={left} x={EYE_X[0]} />
      <Eye kind={right} x={EYE_X[1]} />
    </g>
  );
}

function Mouth({ kind }: { kind: AvatarTraits["mouth"] }) {
  switch (kind) {
    case "smile":
      return <path d="M41 71 Q50 80 59 71" fill="none" stroke={INK} strokeWidth={3.5} strokeLinecap="round" />;
    case "open":
      return (
        <g>
          <path d="M40 70 Q50 86 60 70 Z" fill={INK} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
          <ellipse cx={50} cy={78} rx={5} ry={2.6} fill="#E8436F" />
        </g>
      );
    case "grin":
      return <path d="M38 69 H62 Q60 83 50 83 Q40 83 38 69 Z" fill="#fff" stroke={INK} strokeWidth={3} strokeLinejoin="round" />;
    case "o":
      return <ellipse cx={50} cy={75} rx={4.5} ry={5.5} fill={INK} />;
    case "tongue":
      return (
        <g>
          <path d="M45 74 Q50 85 55 74 Z" fill="#E8436F" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
          <path d="M40 71 Q50 77 60 71" fill="none" stroke={INK} strokeWidth={3.5} strokeLinecap="round" />
        </g>
      );
  }
}

function HeadphonesBand() {
  return <path d="M20 60 Q20 20 50 20 Q80 20 80 60" fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" />;
}

function Accessory({ traits, animated, phase }: { traits: AvatarTraits; animated: boolean; phase: CSSProperties }) {
  const top = traits.body === "squircle" ? 30 : traits.body === "round" ? 29 : 28;
  switch (traits.accessory) {
    case "sprout":
      return (
        <g className={animated ? "avatar-sway" : undefined} style={phase}>
          <path d={`M50 ${top + 1} Q49 ${top - 9} 51 ${top - 15}`} fill="none" stroke="#1FAE5B" strokeWidth={3.5} strokeLinecap="round" />
          <path d={`M51 ${top - 10} Q60 ${top - 20} 68 ${top - 13} Q59 ${top - 5} 51 ${top - 10} Z`} fill="#1FAE5B" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
          <path d={`M50 ${top - 6} Q41 ${top - 15} 33 ${top - 9} Q42 ${top - 1} 50 ${top - 6} Z`} fill="#4CD27F" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        </g>
      );
    case "party":
      return (
        <g>
          <path d={`M38 ${top + 3} L50 ${top - 22} L62 ${top + 3} Z`} fill="#FFC928" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
          <path d={`M44 ${top - 9} L56 ${top - 9}`} stroke="#E8436F" strokeWidth={3} />
          <circle cx={50} cy={top - 23} r={4} fill="#E8436F" stroke={INK} strokeWidth={2} />
        </g>
      );
    case "crown":
      return (
        <g>
          <path
            d={`M33 ${top + 3} L35 ${top - 14} L43 ${top - 6} L50 ${top - 18} L57 ${top - 6} L65 ${top - 14} L67 ${top + 3} Z`}
            fill="#FFC928"
            stroke={INK}
            strokeWidth={3}
            strokeLinejoin="round"
          />
          <circle cx={50} cy={top - 4} r={2.6} fill="#E8436F" />
        </g>
      );
    case "bow":
      return (
        <g transform={`translate(64 ${top - 2})`}>
          <path d="M0 0 L-10 -8 L-10 7 Z" fill="#E8436F" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
          <path d="M0 0 L10 -8 L10 7 Z" fill="#E8436F" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
          <circle r={3.2} fill="#F25CA8" stroke={INK} strokeWidth={2} />
        </g>
      );
    case "cap":
      return (
        <g>
          <path d={`M22 ${top + 14} Q24 ${top - 8} 50 ${top - 8} Q76 ${top - 8} 78 ${top + 14} Z`} fill="#2F6FED" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
          <path d={`M62 ${top + 12} H90 Q88 ${top + 19} 62 ${top + 18} Z`} fill="#2F6FED" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
          <circle cx={50} cy={top - 8} r={3} fill="#FFC928" stroke={INK} strokeWidth={2} />
        </g>
      );
    case "headphones":
      return (
        <g fill="#8B4DE8" stroke={INK} strokeWidth={3}>
          <rect x={11} y={50} width={13} height={20} rx={6} />
          <rect x={76} y={50} width={13} height={20} rx={6} />
        </g>
      );
    case "glasses":
      return (
        <g fill="#fff" fillOpacity={0.25} stroke={INK} strokeWidth={3}>
          <circle cx={EYE_X[0]} cy={EYE_Y} r={10} />
          <circle cx={EYE_X[1]} cy={EYE_Y} r={10} />
          <path d={`M48 ${EYE_Y} H52`} fill="none" />
        </g>
      );
    default:
      return null;
  }
}
