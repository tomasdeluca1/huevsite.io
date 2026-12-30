import type { ComponentProps } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { FOCUS_RING } from "@/components/ui/classes";
import { discoverySection, type DiscoverySectionId } from "@/lib/discovery-nav";
import { cn } from "@/lib/utils";

type Variant = "pill" | "card-cta" | "ghost" | "inline" | "stacked";

// El color cambia al instante; lo único que se anima es transform.
const BASE = `group/dl inline-flex min-h-11 items-center justify-center gap-2 motion-safe:transition-transform motion-safe:duration-200 motion-safe:active:scale-[0.97] ${FOCUS_RING}`;

const VARIANTS: Record<Variant, string> = {
  /** Chip compacto: grupos de links y "volver". */
  pill: "rounded-full border border-white/10 bg-white/[0.04] px-4 text-[13px] font-bold text-white/80 hover:border-white/30 hover:bg-white/[0.08] hover:text-white",
  /** El botón principal de una tarjeta o un estado vacío. */
  "card-cta": "rounded-xl bg-[var(--accent)] px-5 text-sm font-extrabold text-black hover:brightness-110 active:brightness-90",
  /** El botón secundario, al lado de un CTA. */
  ghost: "rounded-xl border border-white/15 px-5 text-sm font-bold text-white/85 hover:border-white/30 hover:bg-white/[0.05] hover:text-white",
  /** Link de texto: pies, encabezados de bloque, navegación secundaria. */
  inline: "gap-1.5 rounded-lg text-[13px] font-semibold text-white/65 underline decoration-transparent underline-offset-4 hover:text-white hover:decoration-current",
  /** Ícono arriba y texto abajo: barras flotantes de celular. */
  stacked: "flex-col gap-1.5 whitespace-nowrap rounded-2xl py-1.5 font-[family-name:var(--font-display)] text-[11px] font-medium leading-none tracking-[0.005em] text-white/65 hover:text-white active:text-white",
};

/** La misma forma para lo que comparte barra con un DiscoveryLink "stacked" y no es una sección. */
export const STACKED_ITEM = cn(BASE, VARIANTS.stacked);

const ICON_SIZE: Record<Variant, number> = { pill: 15, "card-cta": 16, ghost: 16, inline: 14, stacked: 18 };

interface DiscoveryLinkProps extends Omit<ComponentProps<typeof Link>, "href"> {
  section: DiscoverySectionId;
  variant?: Variant;
  /** "name" es el nombre de la sección; "cta", la acción. Por defecto, los botones usan la acción. */
  label?: "name" | "cta";
  /** Un enlace profundo dentro de la sección, como /feed?launch=<id>. */
  href?: string;
  /** Flecha a la izquierda, para volver a la sección. */
  back?: boolean;
  /** Flecha a la derecha. */
  arrow?: boolean;
}

/** El link a Builders Hunt, Explorar o Ranking. `children` reemplaza el texto. */
export function DiscoveryLink({
  section, variant = "inline", label, href, back = false, arrow = false, className, children, ...props
}: DiscoveryLinkProps) {
  const t = useTranslations("discovery");
  const { href: sectionHref, icon: Icon, nameKey, ctaKey } = discoverySection(section);
  const withCta = (label ?? (variant === "card-cta" || variant === "ghost" ? "cta" : "name")) === "cta";
  const size = ICON_SIZE[variant];

  return (
    <Link href={href ?? sectionHref} className={cn(BASE, VARIANTS[variant], className)} {...props}>
      {back && <ArrowLeft size={size} aria-hidden className="shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover/dl:-translate-x-0.5" />}
      <Icon
        size={size}
        strokeWidth={variant === "stacked" ? 1.5 : 2}
        aria-hidden
        className={cn(
          "shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover/dl:-translate-y-0.5",
          variant !== "card-cta" && variant !== "stacked" && "text-[var(--accent)]",
        )}
      />
      {children ?? t(withCta ? ctaKey : nameKey)}
      {arrow && <ArrowRight size={size} aria-hidden className="shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover/dl:translate-x-0.5" />}
    </Link>
  );
}
