"use client"

import { HeroBlock } from "@/components/blocks/HeroBlock"
import { BuildingBlock } from "@/components/blocks/BuildingBlock"
import { GitHubBlock } from "@/components/blocks/GitHubBlock"
import { ProjectBlock } from "@/components/blocks/ProjectBlock"
import { MetricBlock, SocialBlock, CVBlock } from "@/components/blocks/Widgets"
import { StackBlock, CommunityBlock, WritingBlock } from "@/components/blocks/ExtraBlocks"
import { MediaBlock, CertificationBlock, AchievementBlock, CustomBlock, CollabBlock } from "@/components/blocks/NewBlocks"
import type { BlockData, ProfileBadge } from "@/lib/profile-types"
import { useBlockPreview } from "@/lib/block-preview-context"

export interface ProfileBlockProps {
  block: BlockData
  accentColor: string
  subscriptionTier?: "free" | "pro"
  isWinner?: boolean
  winnerWeek?: string | null
  badges?: ProfileBadge[]
  username?: string
}

/**
 * Un bloque tal como sale en el perfil. Lo comparten el perfil público (ProfileGrid)
 * y el editor de orden en celular del dashboard, así los dos muestran lo mismo.
 */
export function ProfileBlock({ block, accentColor, subscriptionTier, isWinner, winnerWeek, badges, username }: ProfileBlockProps) {
  // Los bloques vienen del profile-service con todas las propiedades esparcidas.
  const props = {
    data: block as any,
    accentColor
  }

  switch (block.type) {
    case "hero":
      return <HeroBlock {...props} subscriptionTier={subscriptionTier} isWinner={isWinner} badges={badges} username={username} winnerWeek={winnerWeek} />
    case "building":
      return <BuildingBlock {...props} />
    case "github":
      return <GitHubBlock {...props} />
    case "project":
      return <ProjectBlock {...props} />
    case "metric":
      return <MetricBlock {...props} />
    case "stack":
      return <StackBlock {...props} />
    case "social":
      return <SocialBlock {...props} />
    case "community":
      return <CommunityBlock {...props} />
    case "writing":
      return <WritingBlock {...props} />
    case "cv":
      return <CVBlock {...props} />
    case "media":
      return <MediaBlock {...props} />
    case "certification":
      return <CertificationBlock {...props} />
    case "achievement":
      return <AchievementBlock {...props} />
    case "custom":
      return <CustomBlock {...props} />
    case "collab":
      return <CollabBlock {...props} />
    default:
      return null
  }
}

/** Nombre y tagline cuando la vista no tiene hero, para que nunca quede sin identidad. */
export function ProfileIdentityFallback({ displayName, tagline }: { displayName: string; tagline?: string }) {
  const isPreview = useBlockPreview()
  return (
    <div className={`huevsite-block flex flex-col justify-center text-left bg-[var(--surface)] border border-[var(--border)] rounded-[2rem] ${isPreview ? 'p-3' : 'p-8'}`}>
      <h1 className={`font-extrabold text-white mb-1 truncate ${isPreview ? 'text-xs' : 'text-3xl'}`}>{displayName}</h1>
      <p className={`text-[var(--text-dim)] font-mono truncate ${isPreview ? 'text-[9px]' : 'text-sm'}`}>// {tagline || 'builder'}</p>
    </div>
  )
}
