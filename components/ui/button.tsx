import Link from "next/link";
import { forwardRef, type ButtonHTMLAttributes, type ComponentProps } from "react";
import { cn } from "@/utils/cn";
import { Spinner } from "./spinner";

const variants = {
  primary: "bg-harvest text-ink border-2 border-ink shadow-pop-sm hover:-translate-y-0.5 hover:shadow-pop active:translate-y-0.5 active:shadow-none",
  dark: "bg-ink text-white border-2 border-ink shadow-[0_3px_0_0_var(--color-harvest)] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none",
  sun: "bg-sun text-ink border-2 border-ink shadow-pop-sm hover:-translate-y-0.5 hover:shadow-pop active:translate-y-0.5 active:shadow-none",
  outline: "bg-paper text-ink border-2 border-ink hover:bg-cream",
  ghost: "bg-transparent text-current hover:bg-ink/5",
  "ghost-dark": "bg-white/10 text-white hover:bg-white/20 border border-white/15",
  danger: "bg-berry text-white border-2 border-ink shadow-pop-sm hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none",
} as const;

const sizes = {
  sm: "h-9 px-3 text-sm gap-1.5 rounded-xl",
  md: "h-11 px-5 text-[15px] gap-2 rounded-2xl",
  lg: "h-14 px-7 text-lg gap-2.5 rounded-2xl",
  xl: "h-16 px-9 text-xl gap-3 rounded-[1.25rem]",
  icon: "h-11 w-11 rounded-2xl",
} as const;

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string) {
  return cn(
    "inline-flex select-none items-center justify-center font-semibold transition-all duration-150 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
    variants[variant],
    sizes[size],
    className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading = false, className, children, disabled, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClasses(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner className="h-4 w-4" /> : null}
      {children}
    </button>
  );
});

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <Link className={buttonClasses(variant, size, className)} {...props} />;
}
