import { Compass, Rocket, Trophy, type LucideIcon } from "lucide-react";

export type DiscoverySectionId = "hunt" | "explore" | "ranking";

export interface DiscoverySection {
  id: DiscoverySectionId;
  /** La ruta canónica. */
  href: string;
  icon: LucideIcon;
  /** Claves del namespace `discovery`: el nombre de la sección y el botón que lleva a ella. */
  nameKey: string;
  ctaKey: string;
}

/**
 * Fuente única de Builders Hunt, Explorar y Ranking: ruta, ícono y nombre.
 * Todo link a una de las tres sale de acá, casi siempre con <DiscoveryLink>.
 * El orden es el de las tabs de DiscoveryHeader.
 */
export const DISCOVERY_SECTIONS: readonly DiscoverySection[] = [
  { id: "hunt", href: "/feed", icon: Rocket, nameKey: "navBuildersHunt", ctaKey: "ctaBuildersHunt" },
  { id: "explore", href: "/explore", icon: Compass, nameKey: "navExplore", ctaKey: "ctaExplore" },
  { id: "ranking", href: "/leaderboard", icon: Trophy, nameKey: "navRanking", ctaKey: "ctaRanking" },
];

export function discoverySection(id: DiscoverySectionId): DiscoverySection {
  return DISCOVERY_SECTIONS.find((section) => section.id === id)!;
}

export function discoveryHref(id: DiscoverySectionId): string {
  return discoverySection(id).href;
}

/** La sección de una ruta. /feed/sponsor y un usuario como /explorer no son ninguna. */
export function activeDiscoverySection(pathname: string): DiscoverySectionId | null {
  const path = pathname.replace(/\/+$/, "");
  return DISCOVERY_SECTIONS.find((section) => section.href === path)?.id ?? null;
}
