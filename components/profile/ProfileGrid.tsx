"use client"

import { motion } from "framer-motion"
import { ProfileBlock, ProfileIdentityFallback } from "@/components/profile/ProfileBlock"
import type { BlockData, ProfileBadge } from "@/lib/profile-types"
import { trackClick } from "@/components/analytics/AnalyticsTracker"
import { showsOnMobile, sortForMobile } from "@/lib/mobile-order"
import { isRetiredBlockType } from "@/lib/retired-blocks"
import type { CSSProperties } from "react"

interface ProfileGridProps {
  blocks: BlockData[]
  accentColor: string
  displayName?: string
  tagline?: string
  subscriptionTier?: "free" | "pro"
  userId?: string
  isWinner?: boolean
  winnerWeek?: string | null
  badges?: ProfileBadge[]
  username?: string
}

export function ProfileGrid({ blocks, accentColor, displayName, tagline, subscriptionTier, userId, isWinner = false, winnerWeek = null, badges = [], username }: ProfileGridProps) {
  // Filtrar solo bloques visibles y ordenar
  const visibleBlocks = blocks
    .filter(block => block.visible && !isRetiredBlockType(block.type))
    .sort((a, b) => a.order - b.order)

  // El hero puede ser solo-escritorio o solo-celular: la tarjeta de respaldo (nombre y
  // tagline) se calcula por vista, así ninguna vista se queda sin identidad.
  const hasHeroMobile = visibleBlocks.some(b => b.type === 'hero' && showsOnMobile(b));
  const hasHeroDesktop = visibleBlocks.some(b => b.type === 'hero' && b.visibleOn !== 'mobile');
  const fallbackViewClass = hasHeroMobile ? ' hidden md:block' : hasHeroDesktop ? ' md:hidden' : '';
  // Cero bloques visibles en celular (todos "solo escritorio"),
  // aunque el DOM tenga bloques.
  const emptyOnMobileOnly = visibleBlocks.length > 0 && !visibleBlocks.some(showsOnMobile);

  // Orden propio de celular. El HTML se queda en el orden de `order` (el que lee
  // Google y recorre el teclado); en celular el CSS lo reordena con
  // `order: var(--mo)`. El índice en sortForMobile ES el valor de --mo, así los
  // bloques sin orden propio (mobileOrder null) quedan al final sin cálculo extra.
  const mobileIndex = new Map(sortForMobile(visibleBlocks).map((b, i) => [b.id, i]))
  
  const handleBlockClick = (blockId: string) => {
    if (userId) {
      trackClick(userId, blockId);
    }
  };

  const getGridClasses = (block: BlockData) => {
    const col = block.col_span || 1;
    const row = block.row_span || 1;
    // Visibilidad por vista: se oculta con CSS, nunca se saca del DOM, así el HTML
    // (buscadores, teclado) queda completo en las dos vistas. El `order` de un
    // bloque con display:none es inerte, convive con --mo sin conflicto.
    const view = block.visibleOn === 'desktop' ? ' hidden md:block' : block.visibleOn === 'mobile' ? ' md:hidden' : '';
    return `col-span-${col} row-span-${row}${view}`;
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="huevsite-grid"
    >
      {/* Fallback Header if no Hero block exists */}
      {(!hasHeroMobile || !hasHeroDesktop) && displayName && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`col-2${fallbackViewClass}`}
        >
          <ProfileIdentityFallback displayName={displayName} tagline={tagline} />
        </motion.div>
      )}
      {visibleBlocks.map((block, index) => (
        <motion.div
          key={block.id}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.05, duration: 0.4 }}
          className={getGridClasses(block)}
          style={{ "--mo": mobileIndex.get(block.id) ?? 0 } as CSSProperties}
          onClickCapture={() => handleBlockClick(block.id)}
        >
          <ProfileBlock
            block={block}
            accentColor={accentColor}
            subscriptionTier={subscriptionTier}
            isWinner={isWinner}
            winnerWeek={winnerWeek}
            badges={badges}
            username={username}
          />
        </motion.div>
      ))}

      {/* Empty state (solo en celular cuando todos los bloques son solo-escritorio) */}
      {emptyOnMobileOnly && (
        <div className="col-span-4 huevsite-block text-center p-12 md:hidden">
          <p className="text-muted-foreground">
            Este bloque está más vacío que el INDEC.
          </p>
        </div>
      )}

      {/* Empty state */}
      {visibleBlocks.length === 0 && (
        <div className="col-span-4 huevsite-block text-center p-12">
          <p className="text-muted-foreground">
            Este bloque está más vacío que el INDEC.
          </p>
        </div>
      )}
    </motion.div>
  )
}
