"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy
} from "@dnd-kit/sortable";
import {
  Save, Eye, EyeOff, Layout as LayoutIcon, Smartphone, Settings, LogOut, Plus, MessageSquare,
  Activity, Compass, Trash2, Copy, Check, Trophy, ArrowUpRight, BadgeCheck, ArrowLeft, Lock, Globe, ChevronRight,
  Globe2, AlertCircle, SendHorizontal, ChevronDown, X, Rocket, Palette, MoreHorizontal
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslations } from "next-intl";

import { MOCK_PROFILE } from "@/lib/mock-profile";
import { BlockData, BlockType, ProfileData, PRESET_COLORS, getContrastColor, isDarkColor, MAX_FREE_BLOCKS, MAX_PRO_BLOCKS, type ProjectBlockData } from "@/lib/profile-types";
import { HeroBlock } from "@/components/blocks/HeroBlock";
import { BuildingBlock } from "@/components/blocks/BuildingBlock";
import { GitHubBlock } from "@/components/blocks/GitHubBlock";
import { ProjectBlock } from "@/components/blocks/ProjectBlock";
import { MetricBlock, SocialBlock, CVBlock } from "@/components/blocks/Widgets";
import { StackBlock, CommunityBlock, WritingBlock } from "@/components/blocks/ExtraBlocks";
import { MediaBlock, CertificationBlock, AchievementBlock, CustomBlock, CollabBlock } from "@/components/blocks/NewBlocks";
import { SortableBlock } from "@/components/dashboard/SortableBlock";
import { MobileBoardEditor } from "@/components/dashboard/MobileBoardEditor";
import { hasMobileOrder, isInMobileProfile, moveInMobileOrder, nextMobileOrder, sortForMobile, stepInMobileOrder } from "@/lib/mobile-order";
import { isRetiredBlockType } from "@/lib/retired-blocks";
import { applyLayoutSnapshot, snapshotLayout, type LayoutSnapshotItem } from "@/lib/board-layout";
import { BlockSelector } from "@/components/dashboard/BlockSelector";
import { BlockEditorModal } from "@/components/dashboard/BlockEditorModal";
import { ColorPicker } from "@/components/dashboard/ColorPicker";
import { FeedbackModal } from "@/components/dashboard/FeedbackModal";
import { McpAccessModal } from "@/components/dashboard/McpAccessModal";
import { OnboardingModal } from "@/components/dashboard/OnboardingModal";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { saveDashboard } from "@/lib/dashboard-save";
import { ScoreInfoModal } from "@/components/social/ScoreInfoModal";
import { TestimonialNudgeToast } from "@/components/dashboard/TestimonialNudgeToast";
import { UpgradeModal } from "@/components/dashboard/UpgradeModal";
import { SponsoredSlot } from "@/components/sponsors/SponsoredSlot";
import { DashboardBar, MobileTabBar, type DashboardTab, type SaveState } from "@/components/dashboard/shell/DashboardBar";
import { DashboardHome } from "@/components/dashboard/shell/DashboardHome";
import { ProLine } from "@/components/dashboard/shell/ProLine";
import { DesignPanel } from "@/components/dashboard/shell/DesignPanel";
import { BoardOptionsSheet } from "@/components/dashboard/shell/BoardOptionsSheet";
import { Segmented } from "@/components/ui/Segmented";
import { FOCUS_RING } from "@/components/ui/classes";
import { StatsTab } from "@/components/dashboard/shell/StatsTab";
import { SettingsTab, type SettingsSection } from "@/components/dashboard/shell/SettingsTab";
import { ShareProfileModal } from "@/components/share/ShareProfileModal";
import { copyToClipboard, profileShareUrl } from "@/lib/share-utils";
import { useShareCelebration } from "@/components/dashboard/shell/useShareCelebration";
import { useProfilePulse } from "@/components/dashboard/shell/PulseStrip";
import { Celebrations } from "@/components/dashboard/shell/Celebrations";
import { InsightsTab } from "@/components/dashboard/InsightsTab";
import { ProfileEditModal } from "@/components/dashboard/ProfileEditModal";
import { DomainConnectionCard } from "@/components/dashboard/DomainConnectionCard";
import { TwitterWarning } from "@/components/dashboard/TwitterWarning";
import { ReferralDashboard } from "@/components/dashboard/ReferralDashboard";
import { GitHubData, OnboardingCompletionData, Role, LayoutOption } from "@/lib/onboarding-types";
import { DeleteAccountModal } from "@/components/dashboard/DeleteAccountModal";
import { LinktreeRefactorModal } from "@/components/dashboard/LinktreeRefactorModal";
import { getFreeTrialState, hasProAccess } from "@/lib/pro-access";
import { getProfileBadges, ALL_BADGE_KEYS, BADGE_CATALOG } from "@/lib/profile-badges";
import { BadgeItem } from "@/components/profile/BadgeItem";
import { ProFeatureTour } from "@/components/dashboard/ProFeatureTour";
import { TrialExpiredBlockChooser } from "@/components/dashboard/TrialExpiredBlockChooser";
import { ProfileStudio } from "@/components/dashboard/ProfileStudio";
import { ConfirmDeleteDialog } from "@/components/dashboard/ConfirmDeleteDialog";
import { LaunchOnHuevsiteModal } from "@/components/dashboard/LaunchOnHuevsiteModal";
import { launchIntent, withoutLaunchIntent, type CreateProjectResult, type LaunchTarget, type ProjectDraft } from "@/lib/launch-submission";
import { applyLinkOrder } from "@/lib/link-layout";
import { parseLinkBoxStyle, parseProfileLayout, type LinkBoxStyle, type ProfileLayoutMode } from "@/lib/profile-layout";
import { HuevLoader } from "@/components/ui/HuevLoader";

// "transfer" NO va en estas listas a propósito. La pestaña era Pro-only, o sea
// que la veía el que acababa de pagar, y al tocarla saltaba un alert() diciendo
// "Función inhabilitada temporalmente" (handleTransferProject más abajo, con el
// fetch comentado). Un tab muerto es lo peor que se puede encontrar justo
// después del checkout. El panel y el endpoint /api/profile/transfer quedan en
// el repo: para reactivarlo, agregá "transfer" a las dos listas y descomentá el
// fetch. Antes de eso hay que resolver que la transferencia pisa el perfil del
// destinatario (name/tagline/image/accent) y no valida sus límites de bloques.
const DASHBOARD_TABS = ["board", "projects", "insights", "domain"] as const;
const PRO_ONLY_TABS = ["insights", "domain"] as const;

export default function DashboardPage() {
  const t = useTranslations("dashboard");
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [blocksLoading, setBlocksLoading] = useState(true);
  const loading = profileLoading || blocksLoading;
  const [profileLoadFailed, setProfileLoadFailed] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<SaveState>("idle");
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [editingBlock, setEditingBlock] = useState<BlockData | null>(null);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isMcpOpen, setIsMcpOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [isDeletePending, setIsDeletePending] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isScoreInfoOpen, setIsScoreInfoOpen] = useState(false);
  const scoreOpenerRef = useRef<HTMLButtonElement | null>(null);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isDeleteAccountOpen, setIsDeleteAccountOpen] = useState(false);
  const [isLinktreeRefactorOpen, setIsLinktreeRefactorOpen] = useState(false);
  const [isShareProfileOpen, setIsShareProfileOpen] = useState(false);
  const [shareCelebrate, setShareCelebrate] = useState(false);
  // El flujo "Postular build". blockId: el proyecto desde el que se abrió, si hubo uno.
  const [submitBuild, setSubmitBuild] = useState<{ blockId: string | null; target?: LaunchTarget } | null>(null);
  const dashboardShareButtonRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const shareOpenerRef = useRef<HTMLButtonElement | null>(null);
  const [isClaimingTrial, setIsClaimingTrial] = useState(false);
  const [trialBannerDismissed, setTrialBannerDismissed] = useState(false);
  const [blockChooserResolved, setBlockChooserResolved] = useState(false);
  const [isProTourOpen, setIsProTourOpen] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [isRefactoringFromLinktree, setIsRefactoringFromLinktree] = useState(false);
  const [tempProfileData, setTempProfileData] = useState({
    username: '',
    display_name: '',
    email: '',
    tagline: '',
    avatarUrl: '',
    githubHandle: '',
    country: '',
    gender: ''
  });
  const [copied, setCopied] = useState(false);
  const [referralCopied, setReferralCopied] = useState(false);
  const initialProfileRequestRef = useRef<Promise<BlockData[] | undefined> | null>(null);
  // Board preset que se está editando en el dashboard (0-2). Arranca en el publicado.
  const [selectedBoardIndex, setSelectedBoardIndex] = useState<number>(0);
  const [isPublishingBoard, setIsPublishingBoard] = useState(false);
  // Guarda siempre solo: el botón Guardar y su interruptor quedaron de antes.
  const autoSaveEnabled = true;
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveAttemptRef = useRef(0);
  const lastSavedVersionRef = useRef<string>("");
  const justLoadedRef = useRef(true);
  const pulse = useProfilePulse();
  // Solo en la primera carga alineamos el board editado con el publicado; en
  // refetches posteriores respetamos el board que el usuario está editando.
  const boardInitRef = useRef(false);
  const [tab, setTab] = useState<DashboardTab>("home");
  const [settingsSection, setSettingsSection] = useState<SettingsSection | null>(null);
  const [isDesignOpen, setIsDesignOpen] = useState(false);
  const [isBoardOptionsOpen, setIsBoardOptionsOpen] = useState(false);
  const [studioSave, setStudioSave] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [previewKey, setPreviewKey] = useState(0);
  const [domain, setDomain] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<{ isValid: boolean; message: string; needsTxtVerification?: boolean; txtRecord?: { host: string; value: string } } | null>(null);
  // Vista del tablero: 'mobile' muestra el board como en un celular y ordena esa vista.
  const [viewMode, setViewMode] = useState<'desktop' | 'mobile'>('desktop');
  // true si el orden de celular cambió y todavía no se guardó (handleSave lo manda).
  const [mobileDirty, setMobileDirty] = useState(false);
  // Orden de celular tal como estaba al empezar a editarlo (por id), para poder descartar.
  const mobileSnapshotRef = useRef<Map<string, number | null> | null>(null);
  // Sube con cada cambio del orden de celular: si cambió mientras se guardaba, falta guardar otra vez.
  const mobileRevisionRef = useRef(0);
  const supabase = createClient();
  const isPro = profile?.hasProAccess === true;

  const normalizeDomainInput = (value: string) =>
    value.trim().replace(/^(?:https?:\/\/)?/i, "").replace(/^www\./i, "").split("/")[0].toLowerCase();

  const getDomainGuide = (value: string) => {
    const normalized = normalizeDomainInput(value);
    const labels = normalized.split(".").filter(Boolean);

    if (!normalized || labels.length < 2) {
      return {
        normalized,
        isSubdomain: false,
        host: "@",
        targetType: "A Record",
        targetValue: "216.150.1.1",
        recommendation: t("page.domainGuideEmptyRecommendation"),
        steps: [
          t("page.domainGuideEmptyStep1"),
          t("page.domainGuideEmptyStep2"),
          t("page.domainGuideEmptyStep3"),
        ],
      };
    }

    const isSubdomain = labels.length > 2;
    const host = isSubdomain ? labels.slice(0, -2).join(".") : "@";

    return {
      normalized,
      isSubdomain,
      host,
      targetType: isSubdomain ? "CNAME" : "A Record",
      targetValue: isSubdomain ? "cname.vercel-dns.com" : "216.150.1.1",
      recommendation: isSubdomain
        ? t("page.domainGuideSubdomainRecommendation")
        : t("page.domainGuideRootRecommendation"),
      steps: isSubdomain
        ? [
            t("page.domainGuideSaveDomain"),
            t("page.domainGuideCreateCname", { host }),
            t("page.domainGuideRunCheck"),
          ]
        : [
            t("page.domainGuideSaveDomain"),
            t("page.domainGuideCreateARecord"),
            t("page.domainGuideRunCheck"),
          ],
    };
  };

  const domainGuide = getDomainGuide(domain);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/login';
  };

  const handleCopyUrl = async () => {
    if (!profile) return;
    if (!(await copyToClipboard(profileShareUrl(profile.username)))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDeleteAccount = async (confirmation: string) => {
    setIsDeletingAccount(true);

    try {
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmation }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || t("page.errorDeleteAccount"));
      }

      localStorage.removeItem("huevsite_autosave");
      localStorage.removeItem("huevsite_onboarding_seen");
      localStorage.removeItem("huevsite_explore_last_activity");
      localStorage.removeItem("huevsite_explore_sort");
      localStorage.removeItem("huevsite_explore_category");
      localStorage.removeItem("huevsite_explore_search");
      localStorage.removeItem("huevsite_explore_gender");
      localStorage.removeItem("huevsite_explore_country");
      localStorage.removeItem("huevsite_explore_continent");
      sessionStorage.removeItem("huevsite_explore_list");
      sessionStorage.removeItem("huevsite_from_explore");

      await supabase.auth.signOut();
      window.location.href = "/?accountDeleted=1";
    } catch (error: any) {
      console.error("Error deleting account:", error);
      alert(error.message || t("page.errorDeleteAccount"));
      setIsDeletingAccount(false);
    }
  };

  const handleLinktreeRefactor = async (url: string) => {
    setIsRefactoringFromLinktree(true);

    try {
      const response = await fetch("/api/profile/refactor-linktree", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ url }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || t("page.errorRefactorBoard"));
      }

      await fetchProfile();
      setIsLinktreeRefactorOpen(false);
    } catch (error: any) {
      alert(error.message || t("page.errorRefactorBoard"));
    } finally {
      setIsRefactoringFromLinktree(false);
    }
  };

  // Refresh GitHub block stats in the background (skips if fresh < 12h).
  // Keeps real stars/repos/followers/heatmap/commits up to date without
  // blocking the editor or the public profile pages.
  const syncGitHubStats = (blocks: BlockData[], isActive: () => boolean) => {
    if (!blocks.some((block) => block.type === 'github')) return;

    fetch('/api/github/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
      .then(r => (r.ok ? r.json() : null))
      .then(res => {
        if (!isActive() || !res?.updated?.length) return;
        setProfile(prev => prev ? {
          ...prev,
          blocks: prev.blocks.map(b => {
            const u = res.updated.find((x: any) => x.id === b.id);
            return u ? { ...b, stats: u.stats } : b;
          }),
        } : prev);
      })
      .catch(() => { /* non-blocking: keep existing stats on failure */ });
  };

  const fetchProfile = async () => {
    try {
      const response = await fetch('/api/profile');

      if (!response.ok) {
        if (response.status === 404) {
          window.location.href = '/onboarding';
          return;
        }
        if (response.status === 401) {
          window.location.href = '/login';
          return;
        }
        throw new Error(`Failed to fetch profile: ${response.status}`);
      }

      const data = await response.json();

      const transformedProfile: ProfileData = {
        id: data.profile.id,
        username: data.profile.username,
        displayName: data.profile.name || data.profile.username,
        email: data.profile.email || "",
        accentColor: data.profile.accent_color,
        borderRadius: data.profile.border_radius || "1.5rem",
        profileLayout: parseProfileLayout(data.profile.profile_layout),
        linkBoxStyle: parseLinkBoxStyle(data.profile.link_box_style),
        roles: data.profile.roles || [],
        layout: data.profile.layout || null,
        subscriptionTier: (data.profile.subscription_tier === 'pro' || !!data.profile.pro_since) ? 'pro' : 'free',
        hasProAccess: hasProAccess(data.profile),
        extraBlocksFromShare: data.profile.extra_blocks_from_share || 0,
        twitterShareUnlocked: data.profile.twitter_share_unlocked || false,
        hasSeenUpdateFeb25: data.profile.has_seen_update_feb25 || false,
        tagline: data.profile.tagline || "",
        avatarUrl: data.profile.image || "",
        githubHandle: data.profile.github_handle || "",
        country: data.profile.country || "",
        gender: data.profile.gender || "",
        builderScore: data.profile.builder_score || 0,
        aiCredits: data.profile.ai_credits || 0,
        isOnboardingTestUser: data.profile.is_onboarding_test_user || false,
        newsletterSubscribed: data.profile.newsletter_subscribed === true,
        customDomain: data.profile.custom_domain || "",
        referralCode: data.profile.referral_code || "",
        referredBy: data.profile.referred_by || "",
        proReferralsCount: data.profile.pro_referrals_count || 0,
        referralRewardExpiresAt: data.profile.referral_reward_expires_at || null,
        isProfileVerified: data.profile.is_profile_verified || false,
        hasGoodReputation: data.profile.has_good_reputation || false,
        isTopMatchmaker: data.profile.is_top_matchmaker || false,
        freeTrialClaimedAt: data.profile.free_trial_claimed_at || null,
        freeTrialStartedAt: data.profile.free_trial_started_at || null,
        freeTrialEndsAt: data.profile.free_trial_ends_at || null,
        freeTrialLastInsightsViewedAt: data.profile.free_trial_last_insights_viewed_at || null,
        freeTrial: getFreeTrialState(data.profile),
        publishedBoard: data.profile.published_board ?? 0,
        boardNames: data.profile.board_names ?? {},
        blocks: data.blocks.filter((block: any) => !isRetiredBlockType(block.type)).map((block: any) => {
          const { id: _, type: __, order: ___, col_span: ____, row_span: _____, visible: ______, ...cleanData } = block.data || {};
          return {
            id: block.id,
            type: block.type as BlockType,
            order: block.order,
            col_span: block.col_span,
            row_span: block.row_span,
            visible: block.visible,
            mobileOrder: block.mobile_order ?? null,
            visibleOn: block.visible_on || 'both',
            board_index: block.board_index ?? 0,
            ...cleanData
          };
        }),
        badges: getProfileBadges(data.profile, {
          blockCount: (data.blocks || []).length,
          hasWonBuilderOfTheWeek: !!data.hasWonBuilderOfTheWeek,
          blocks: (data.blocks || []).map((b: any) => ({ type: b.type, data: b.data, links: b.data?.links })),
        }),
      };

      setProfile(transformedProfile);
      if (!boardInitRef.current) {
        boardInitRef.current = true;
        setSelectedBoardIndex(transformedProfile.publishedBoard ?? 0);
      }
      setTempProfileData({
        username: transformedProfile.username,
        display_name: transformedProfile.displayName,
        email: transformedProfile.email || '',
        tagline: transformedProfile.tagline || '',
        avatarUrl: transformedProfile.avatarUrl || '',
        githubHandle: transformedProfile.githubHandle || '',
        country: transformedProfile.country || '',
        gender: transformedProfile.gender || ''
      });
      setDomain(transformedProfile.customDomain || "");

      justLoadedRef.current = true;
      if (transformedProfile.blocks.length === 0 || transformedProfile.isOnboardingTestUser) {
        const hasSeen = localStorage.getItem("huevsite_onboarding_seen");
        if (!hasSeen || transformedProfile.isOnboardingTestUser) {
          setIsOnboardingOpen(true);
        }
      }
      setProfileLoadFailed(false);
      return transformedProfile.blocks;
    } catch (error) {
      console.error('Error fetching profile:', error);
      setProfileLoadFailed(true);
    } finally {
      setProfileLoading(false);
    }
  };

  const handleClaimFreeTrial = async () => {
    setIsClaimingTrial(true);
    try {
      const response = await fetch("/api/trial/claim", { method: "POST" });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || t("page.errorActivateTrial"));
      }

      await fetchProfile();
      setIsUpgradeModalOpen(false);
      setIsProTourOpen(true);
    } catch (error: any) {
      alert(error.message || t("page.errorActivateTrial"));
    } finally {
      setIsClaimingTrial(false);
    }
  };

  // Las pestañas viejas (?tab=home|board|projects|insights|more|domain|transfer
  // y ?scrollTo=referrals) siguen llegando desde mails, avisos y /referrals: cada una
  // cae en su lugar nuevo. Sin ?tab=, se abre Inicio en todos los dispositivos.
  useEffect(() => {
    // /dashboard?launch=1 (el rail de /feed) abre el flujo de postulación una sola vez.
    const target = launchIntent(window.location.search);
    if (target) {
      setSubmitBuild({ blockId: null, target });
      window.history.replaceState(null, "", withoutLaunchIntent(window.location.href));
    }
    const params = new URLSearchParams(window.location.search);
    const legacy = params.get("tab");
    if (params.get("scrollTo") === "referrals") { setTab("settings"); setSettingsSection("referrals"); return; }
    if (legacy === "home") { setTab("home"); return; }
    if (legacy === "insights" || legacy === "stats") { setTab("stats"); return; }
    // La vista Proyectos se sacó: el link viejo cae en la grilla.
    if (legacy === "projects") { setTab("profile"); return; }
    if (legacy === "more" || legacy === "settings") { setTab("settings"); return; }
    if (legacy === "domain") { setTab("settings"); setSettingsSection("domain"); return; }
    if (legacy) { setTab("profile"); return; }
    setTab("home");
  }, []);

  // En el teléfono el tablero de escritorio se aplasta a una columna y los
  // controles tapan el bloque. La lista de orden es el editor usable.
  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) setViewMode("mobile");
  }, []);

  const goTab = (next: DashboardTab) => {
    if (next !== "settings") setSettingsSection(null);
    setTab(next);
    mainRef.current?.scrollTo({ top: 0 });
  };

  // La ref comparte la carga inicial entre los dos montajes de Strict Mode.
  useEffect(() => {
    let active = true;
    const isActive = () => active;
    void (initialProfileRequestRef.current ??= fetchProfile()).then((blocks) => {
      if (!active) return;
      if (blocks) syncGitHubStats(blocks, isActive);
      setBlocksLoading(false);
    });
    return () => { active = false; };
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );
  const layoutHistoryRef = useRef<LayoutSnapshotItem[][]>([]);
  const [layoutHistorySize, setLayoutHistorySize] = useState(0);

  const rememberLayout = () => {
    if (!profile) return;
    layoutHistoryRef.current = [...layoutHistoryRef.current.slice(-19), snapshotLayout(profile.blocks)];
    setLayoutHistorySize(layoutHistoryRef.current.length);
  };

  const undoLayout = () => {
    const previous = layoutHistoryRef.current.pop();
    setLayoutHistorySize(layoutHistoryRef.current.length);
    if (!previous) return;
    setProfile((prev) => (prev ? { ...prev, blocks: applyLayoutSnapshot(prev.blocks, previous) } : prev));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      rememberLayout();
      setProfile((prev) => {
        if (!prev) return prev;
        const oldIndex = prev.blocks.findIndex((b) => b.id === active.id);
        const newIndex = prev.blocks.findIndex((b) => b.id === over.id);
        return {
          ...prev,
          // `order` se guarda por posición (saveDashboard): acá también, así la vista de
          // celular, que ordena por `order`, no se queda con el orden anterior.
          blocks: arrayMove(prev.blocks, oldIndex, newIndex).map((b, order) => ({ ...b, order })),
        };
      });
    }
  };

  // Foto del orden de celular guardado, tomada antes del primer cambio pendiente.
  const captureMobileSnapshot = () => {
    if (mobileDirty || mobileSnapshotRef.current) return;
    mobileSnapshotRef.current = new Map(boardBlocks.map(b => [b.id, b.mobileOrder ?? null]));
  };

  // Descarta los cambios pendientes del orden de celular y vuelve al último estado guardado.
  // Es la salida cuando el guardado falla y el cambio de board queda frenado.
  const discardMobileOrder = () => {
    const snap = mobileSnapshotRef.current;
    if (snap) {
      setProfile((prev) => prev ? {
        ...prev,
        blocks: prev.blocks.map(b => snap.has(b.id) ? { ...b, mobileOrder: snap.get(b.id) ?? null } : b),
      } : prev);
    }
    mobileSnapshotRef.current = null;
    setMobileDirty(false);
    setAutoSaveState("idle");
  };

  // Reordenamiento de CELULAR. `reorder` recibe solo los bloques del board que se edita;
  // null = no cambia nada (ver moveInMobileOrder y stepInMobileOrder).
  const applyMobileOrder = (reorder: (board: BlockData[]) => BlockData[] | null) => {
    if (!reorder(boardBlocks)) return;
    captureMobileSnapshot();
    mobileRevisionRef.current++;
    setProfile((prev) => {
      if (!prev) return prev;
      const moved = reorder(prev.blocks.filter(b => (b.board_index ?? 0) === selectedBoardIndex));
      if (!moved) return prev;
      const byId = new Map(moved.map(b => [b.id, b]));
      return { ...prev, blocks: prev.blocks.map(b => byId.get(b.id) ?? b) };
    });
    setMobileDirty(true);
  };

  const handleMobileDragEnd = ({ active, over }: DragEndEvent) => {
    if (over) applyMobileOrder((board) => moveInMobileOrder(board, String(active.id), String(over.id)));
  };

  const handleMobileStep = (id: string, direction: "up" | "down") =>
    applyMobileOrder((board) => stepInMobileOrder(board, id, direction, (b) => isInMobileProfile(b, isPro)));

  // "Volver a seguir el orden de escritorio": mobile_order = NULL en todo el board.
  const resetMobileOrder = () => {
    captureMobileSnapshot();
    mobileRevisionRef.current++;
    setProfile((prev) => prev ? {
      ...prev,
      blocks: prev.blocks.map(b => (b.board_index ?? 0) === selectedBoardIndex ? { ...b, mobileOrder: null } : b),
    } : prev);
    setMobileDirty(true);
  };

  // Publica un board (lo hace el público). Pro-only en el server.
  const publishBoard = async (index: number) => {
    if (!profile || index === (profile.publishedBoard ?? 0)) return;
    const prevPublished = profile.publishedBoard ?? 0;
    setIsPublishingBoard(true);
    setProfile((p) => p ? { ...p, publishedBoard: index } : p);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ published_board: index }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setProfile((p) => p ? { ...p, publishedBoard: prevPublished } : p);
        alert(d.error || t("page.errorPublishBoard"));
      }
    } catch {
      setProfile((p) => p ? { ...p, publishedBoard: prevPublished } : p);
    } finally {
      setIsPublishingBoard(false);
    }
  };

  // Nombre de un board. Vacío = vuelve al nombre por defecto.
  const renameBoard = async (index: number, name: string): Promise<boolean> => {
    const previous = profile?.boardNames ?? {};
    const { [String(index)]: _old, ...rest } = previous;
    const next = name ? { ...rest, [String(index)]: name } : rest;
    setProfile((p) => p ? { ...p, boardNames: next } : p);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ board_names: next }),
      });
      if (!res.ok) throw new Error(`rename failed (${res.status})`);
      return true;
    } catch (e) {
      console.error("Error renaming board:", e);
      setProfile((p) => p ? { ...p, boardNames: previous } : p);
      alert(t("page.errorRenameBoard"));
      return false;
    }
  };

  const removeBlock = async (id: string): Promise<boolean> => {
    if (!id.startsWith('temp-')) {
      try {
        const response = await fetch(`/api/blocks/${id}`, { method: 'DELETE' });
        if (!response.ok) {
          const errorData = await response.json();
          alert(t("page.errorDeleteBlock", { error: errorData.error || t("page.errorUnknown") }));
          return false;
        }
      } catch (error) {
        console.error('Error deleting block:', error);
        alert(t("page.errorNetworkDeleteBlock"));
        return false;
      }
    }

    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        blocks: prev.blocks.filter(b => b.id !== id)
      };
    });
    setEditingBlock((current) => (current?.id === id ? null : current));
    setPreviewKey((key) => key + 1);
    setLastSaved(new Date());
    return true;
  };

  const confirmDeleteBlock = async () => {
    if (!isDeletingId || isDeletePending) return;
    setIsDeletePending(true);
    const ok = await removeBlock(isDeletingId);
    setIsDeletePending(false);
    if (ok) setIsDeletingId(null);
  };

  const BLOCK_TYPE_LABELS: Record<string, string> = {
    hero: t("page.blockTypeHero"), building: t("page.blockTypeBuilding"), github: t("page.blockTypeGithub"), project: t("page.blockTypeProject"),
    stack: t("page.blockTypeStack"), metric: t("page.blockTypeMetric"), social: t("page.blockTypeSocial"), community: t("page.blockTypeCommunity"),
    writing: t("page.blockTypeWriting"), cv: t("page.blockTypeCv"), media: t("page.blockTypeMedia"), certification: t("page.blockTypeCertification"),
    achievement: t("page.blockTypeAchievement"), custom: t("page.blockTypeCustom"), collab: t("page.blockTypeCollab"),
  };

  const hideBlock = async (id: string) => {
    rememberLayout();
    setProfile(prev => {
      if (!prev) return prev;
      return { ...prev, blocks: prev.blocks.map(b => b.id === id ? { ...b, visible: false } : b) };
    });
    if (!id.startsWith("temp-")) {
      try {
        await fetch(`/api/blocks/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visible: false }),
        });
      } catch (e) { console.error("Error hiding block:", e); }
    }
  };

  // Visibilidad por vista (Pro). Optimista; si el servidor la rechaza (o la
  // columna aún no existe) se vuelve al valor anterior y se avisa.
  const handleViewChange = async (id: string, view: 'both' | 'desktop' | 'mobile') => {
    const previous = profile?.blocks.find(b => b.id === id)?.visibleOn || 'both';
    const apply = (v: 'both' | 'desktop' | 'mobile') =>
      setProfile(prev => prev ? { ...prev, blocks: prev.blocks.map(b => b.id === id ? { ...b, visibleOn: v } : b) } : prev);
    apply(view);
    // Avisar (sin prohibir) si el cambio deja el perfil de celular sin ningún bloque visible.
    if (view === 'desktop') {
      const othersOnMobile = boardBlocks.some(b => b.id !== id && isInMobileProfile(b));
      if (!othersOnMobile) alert(t("page.warnNoMobileBlocks"));
    }
    if (id.startsWith("temp-")) return;
    try {
      const res = await fetch(`/api/blocks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visible_on: view }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setLastSaved(new Date());
    } catch (e) {
      console.error("Error saving visible_on:", e);
      apply(previous);
      alert(t("page.errorSaveVisibleOn"));
    }
  };

  const restoreBlock = async (id: string) => {
    rememberLayout();
    setProfile(prev => {
      if (!prev) return prev;
      return { ...prev, blocks: prev.blocks.map(b => b.id === id ? { ...b, visible: true } : b) };
    });
    if (!id.startsWith("temp-")) {
      try {
        await fetch(`/api/blocks/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visible: true }),
        });
      } catch (e) { console.error("Error restoring block:", e); }
    }
  };

  // Solo los bloques del board que se está editando (perfil principal).
  const boardBlocks = (profile?.blocks || []).filter(b => (b.board_index ?? 0) === selectedBoardIndex);
  const visibleBlocks = boardBlocks.filter(b => b.visible !== false);
  const hiddenBlocks = boardBlocks.filter(b => b.visible === false);

  const publishedVisibleBlocks = (profile?.blocks ?? []).filter(
    b => b.visible !== false && (b.board_index ?? 0) === (profile?.publishedBoard ?? 0)
  );
  const showBlockChooser = !isPro && !blockChooserResolved && profile?.freeTrial?.claimed && !profile.freeTrial.active &&
    publishedVisibleBlocks.length > MAX_FREE_BLOCKS + (profile.extraBlocksFromShare || 0);

  // One-time celebration: when a brand-new profile becomes "shareable" (complete
  // enough), open the share modal with confetti exactly once. Persisted in
  // localStorage so it never nags again. No DB writes involved.
  const celebrateShare = useCallback(() => {
    shareOpenerRef.current = dashboardShareButtonRef.current;
    setShareCelebrate(true);
    setIsShareProfileOpen(true);
  }, []);
  const isShareable = Boolean(profile?.displayName && profile.avatarUrl && profile.tagline && visibleBlocks.length >= 3);
  useShareCelebration(profile?.username, !loading && !showBlockChooser && !isUpgradeModalOpen && !submitBuild && isShareable, celebrateShare);

  const openShare = (opener = dashboardShareButtonRef.current) => {
    shareOpenerRef.current = opener;
    setShareCelebrate(false);
    setIsShareProfileOpen(true);
  };

  const handleBlockChooserConfirm = async (keepBlockIds: string[]) => {
    if (!profile) return;
    const hideIds = profile.blocks.filter(b => !keepBlockIds.includes(b.id)).map(b => b.id);
    try {
      await Promise.all(
        hideIds.map(id =>
          fetch(`/api/blocks/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ visible: false }),
          })
        )
      );
      setProfile(prev => prev ? {
        ...prev,
        blocks: prev.blocks.map(b => hideIds.includes(b.id) ? { ...b, visible: false } : b),
      } : prev);
    } catch (err) {
      console.error("Error hiding blocks:", err);
    }
    setBlockChooserResolved(true);
  };

  const addBlock = async (type: BlockType, prefill?: Record<string, any>, opts?: { silent?: boolean }) => {
    // Un solo hero por board: si ya hay uno, se abre ese en vez de duplicar la bio.
    if (type === "hero") {
      const existingHero = boardBlocks.find((b) => b.type === "hero" && b.visible);
      if (existingHero) {
        setEditingBlock(existingHero);
        return;
      }
    }
    const newId = `temp-${type}-${Date.now()}`;
    const colSpan = type === "hero" ? 2 : (type === "github" || type === "project" ? 1 : 1);
    const rowSpan = type === "hero" ? 2 : (type === "github" || type === "project" ? 2 : 1);

    let initialData: any = {
      id: newId,
      type: type,
      order: profile?.blocks.length || 0,
      // null mientras el board no tenga orden propio de celular; si lo tiene, al final.
      mobileOrder: nextMobileOrder(boardBlocks),
      col_span: colSpan,
      row_span: rowSpan,
      visible: true,
      board_index: selectedBoardIndex,
    };

    switch (type) {
      case "hero":
        initialData = {
          ...initialData,
          name: profile?.displayName || "Tu nombre",
          avatarUrl: "",
          tagline: profile?.tagline || "builder",
          description: "Contanos qué estás haciendo...",
          status: "disponible para proyectos",
          location: "Buenos Aires 🇦🇷",
        };
        break;
      case "building":
        initialData = {
          ...initialData,
          project: "Mi proyecto nuevo",
          description: "Descripción del proyecto",
          stack: ["React", "TypeScript", "Tailwind"],
          link: "",
        };
        break;
      case "github":
        initialData = {
          ...initialData,
          username: profile?.githubHandle || "usuario",
          stats: { stars: 0, repos: 0, followers: 0 },
        };
        break;
      case "project":
        initialData = {
          ...initialData,
          title: "Nombre del proyecto",
          description: "Descripción breve",
          imageUrl: "",
          link: "",
          metrics: "",
          stack: [],
          status: "idea",
          launchDate: "",
          archived: false,
        };
        break;
      case "stack":
        initialData = {
          ...initialData,
          items: ["TypeScript", "React", "Node.js", "PostgreSQL"],
        };
        break;
      case "metric":
        initialData = {
          ...initialData,
          label: "MÉTRICA",
          value: "1.2k",
        };
        break;
      case "social":
        initialData = {
          ...initialData,
          links: [
            { platform: "twitter", handle: "", url: "", label: "" },
            { platform: "github", handle: "", url: "", label: "" }
          ]
        };
        break;
      case "community":
        initialData = {
          ...initialData,
          communities: [
            { name: "Ethereum Argentina", color: profile?.accentColor || "#5b6df7" }
          ],
        };
        break;
      case "writing":
        initialData = {
          ...initialData,
          posts: [
            { title: "Mi primer post", link: "", date: "2026-01-01" },
          ],
        };
        break;
      case "cv":
        initialData = {
          ...initialData,
          title: "Descargar CV",
          description: "Mi resumé actualizado",
          fileUrl: "",
        };
        break;
      case "media":
        initialData = {
          ...initialData,
          url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=2564&auto=format&fit=crop",
          title: "Mi diseño / video",
          description: "Un vistazo a mi trabajo más reciente.",
          link: "",
        };
        break;
      case "certification":
        initialData = {
          ...initialData,
          name: "AWS Certified Solutions Architect",
          issuer: "Amazon Web Services",
          date: "2026",
          link: "",
          icon: "",
        };
        break;
      case "achievement":
        initialData = {
          ...initialData,
          title: "1k Followers en X",
          description: "Llegué a un milestone importante para mi proyecto.",
          date: "Octubre 2026",
        };
        break;
      case "custom":
        initialData = {
          ...initialData,
          label: "MI EXPERIENCIA",
          title: "Trabajos Anteriores",
          description: "No solo buildeo, también estuve en empresas piolas.",
          link: "",
        };
        break;
      case "collab":
        initialData = {
          ...initialData,
          users: [{ username: "ejemplo", role: "Co-founder" }]
        };
        break;
    }

    // Optional prefill (e.g. "add project from URL") — only non-empty values
    // override the defaults so a missing OG field keeps its placeholder.
    if (prefill) {
      const clean = Object.fromEntries(
        Object.entries(prefill).filter(([, v]) => v !== "" && v != null)
      );
      initialData = { ...initialData, ...clean };
    }

    setProfile((prev) => prev ? { ...prev, blocks: [...prev.blocks, initialData as BlockData] } : prev);

    try {
      const { id, type: blockType, order, col_span, row_span, visible, board_index, mobileOrder, visibleOn: _visibleOn, ...blockSpecificData } = initialData;
      const response = await fetch('/api/blocks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          colSpan,
          rowSpan,
          data: blockSpecificData,
          visible: true,
          board_index: selectedBoardIndex,
          ...(typeof mobileOrder === "number" ? { mobile_order: mobileOrder } : {}),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        setProfile((prev) => prev ? { ...prev, blocks: prev.blocks.filter(b => b.id !== newId) } : prev);
        alert(errorData.error || t("page.errorCreateBlock"));
        return;
      }

      const { block } = await response.json();
      setProfile((prev) => prev ? {
        ...prev,
        blocks: prev.blocks.map(b => b.id === newId ? { ...b, id: block.id } : b)
      } : prev);
      if (!opts?.silent) setEditingBlock({ ...initialData, id: block.id } as BlockData);
    } catch (error) {
      console.error('Error creating block:', error);
      setProfile((prev) => prev ? { ...prev, blocks: prev.blocks.filter(b => b.id !== newId) } : prev);
    }
  };

  // El producto nuevo del flujo de postulación va siempre al board publicado.
  const createProjectForLaunch = async (draft: ProjectDraft): Promise<CreateProjectResult> => {
    const boardIndex = profile?.publishedBoard ?? 0;
    const mobileOrder = nextMobileOrder((profile?.blocks || []).filter(b => (b.board_index ?? 0) === boardIndex));
    const data = {
      ...draft,
      imageMode: draft.imageUrl ? "og" as const : "favicon" as const,
      metrics: "",
      stack: [],
      status: "launched" as const,
      launchDate: "",
      archived: false,
    };
    const response = await fetch('/api/blocks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: "project",
        colSpan: 1,
        rowSpan: 2,
        data,
        visible: true,
        board_index: boardIndex,
        ...(typeof mobileOrder === "number" ? { mobile_order: mobileOrder } : {}),
      }),
    });
    if (!response.ok) return { ok: false, error: response.status === 403 ? "block_limit" : "generic" };

    const { block } = await response.json();
    const project: ProjectBlockData = {
      ...data,
      id: block.id,
      type: "project",
      order: block.order,
      col_span: 1,
      row_span: 2,
      visible: true,
      mobileOrder,
      visibleOn: "both",
      board_index: boardIndex,
    };
    setProfile((prev) => prev ? { ...prev, blocks: [...prev.blocks, project] } : prev);
    return { ok: true, project };
  };

  const updateBlock = async (updatedBlock: BlockData): Promise<boolean> => {
    setProfile((prev) => {
      if (!prev) return prev;

      const nextProfile = {
        ...prev,
        blocks: prev.blocks.map(b => b.id === updatedBlock.id ? updatedBlock : b)
      };

      if (updatedBlock.type === 'hero') {
        nextProfile.avatarUrl = updatedBlock.avatarUrl || "";
      }

      return nextProfile;
    });

    if (!updatedBlock.id.startsWith('temp-')) {
      try {
        // mobileOrder solo se escribe por /api/blocks/reorder (handleSave); editar un
        // bloque no debe tocarlo (y evita depender de la columna en cada edición).
        // Lo mismo vale para visibleOn: solo lo escribe handleViewChange (gate Pro).
        const { id, mobileOrder: _mo, visibleOn: _vo, ...updatePayload } = updatedBlock;
        const res = await fetch(`/api/blocks/${updatedBlock.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatePayload),
        });
        return res.ok;
      } catch (error) {
        console.error('Error updating block:', error);
        return false;
      }
    }
    return true;
  };

  const renderBlockContent = (block: BlockData) => {
    const props = {
      data: block as any,
      accentColor: profile?.accentColor || '#C8FF00'
    };

    switch (block.type) {
      case "hero": return <HeroBlock {...props} />;
      case "building": return <BuildingBlock {...props} />;
      case "github": return <GitHubBlock {...props} />;
      case "project": return <ProjectBlock {...props} />;
      case "metric": return <MetricBlock {...props} />;
      case "social": return <SocialBlock {...props} />;
      case "stack": return <StackBlock {...props} />;
      case "community": return <CommunityBlock {...props} />;
      case "writing": return <WritingBlock {...props} />;
      case "cv": return <CVBlock {...props} />;
      case "media": return <MediaBlock {...props} />;
      case "certification": return <CertificationBlock {...props} />;
      case "achievement": return <AchievementBlock {...props} />;
      case "custom": return <CustomBlock {...props} />;
      case "collab": return <CollabBlock {...props} />;
      default: return (
        <div className="huevsite-block h-full flex items-center justify-center p-8 border-dashed border-[var(--border-bright)] text-white/20">
          {t("page.ghostBlock")}
        </div>
      );
    }
  };

  const handleColorChange = async (color: string, confirmed: boolean) => {
    const previousColor = profile?.accentColor;
    setProfile(prev => prev ? { ...prev, accentColor: color } : null);
    if (confirmed) {
      try {
        const res = await fetch('/api/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accent_color: color }),
        });
        if (!res.ok) throw new Error(`save failed (${res.status})`);
      } catch (e) {
        console.error('Error saving color:', e);
        setProfile(prev => prev && previousColor ? { ...prev, accentColor: previousColor } : prev);
        alert(t("page.errorSaveColor"));
      }
    }
  };

  const handleBorderRadiusChange = async (value: string) => {
    const previousRadius = profile?.borderRadius;
    setProfile(prev => prev ? { ...prev, borderRadius: value } : null);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ border_radius: value }),
      });
      if (!res.ok) throw new Error(`save failed (${res.status})`);
    } catch (e) {
      console.error('Error saving border radius:', e);
      setProfile(prev => prev ? { ...prev, borderRadius: previousRadius } : prev);
      alert(t("page.errorSaveBorderRadius"));
    }
  };

  // Guarda el orden de celular pendiente del board que se está editando.
  // El payload sale de boardBlocks (depende de selectedBoardIndex),
  // por eso hay que descargarlo ANTES de cambiar de alcance (ver changeScope).
  // Un NULL se manda explícito (vuelve a seguir escritorio). true = nada pendiente o guardado.
  const flushMobileOrder = async (): Promise<boolean> => {
    if (!mobileDirty) return true;
    const revision = mobileRevisionRef.current;
    const mobileItems = boardBlocks
      .filter(b => !b.id.startsWith('temp-'))
      .map(b => ({ id: b.id, mobile_order: b.mobileOrder ?? null }));
    if (mobileItems.length === 0) {
      mobileSnapshotRef.current = null;
      setMobileDirty(false);
      return true;
    }
    try {
      const res = await fetch('/api/blocks/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ view: 'mobile', blocks: mobileItems }),
      });
      if (res.ok) {
        if (mobileRevisionRef.current === revision) {
          mobileSnapshotRef.current = null;
          setMobileDirty(false);
        } else {
          // Se movió otro bloque mientras se guardaba: ese cambio sigue pendiente.
          mobileSnapshotRef.current = new Map(mobileItems.map(b => [b.id, b.mobile_order]));
        }
        return true;
      }
    } catch (e) {
      console.error("Error guardando el orden de celular:", e);
    }
    alert(t("page.errorSaveMobileOrder"));
    return false;
  };

  // Cambiar de board con un reordenamiento de celular sin guardar:
  // primero se guarda lo pendiente del board actual; si no se pudo guardar, NO
  // se cambia (así el orden nunca se descarta ni se escribe en el board equivocado).
  const changeScope = async (apply: () => void): Promise<boolean> => {
    const revision = mobileRevisionRef.current;
    if (mobileDirty && !(await flushMobileOrder())) return false;
    if (mobileRevisionRef.current !== revision) return false;
    apply();
    return true;
  };

  const handleSave = async (version: string) => {
    if (!profile) return;
    const attempt = ++saveAttemptRef.current;
    setAutoSaveState("saving");
    try {
      const builderScore = await saveDashboard(profile, flushMobileOrder);
      if (attempt !== saveAttemptRef.current) return;
      lastSavedVersionRef.current = version;
      if (builderScore !== undefined) {
        setProfile(prev => prev ? { ...prev, builderScore } : prev);
      }
      setLastSaved(new Date());
      setAutoSaveState("saved");
    } catch (error) {
      console.error("Error al guardar:", error);
      if (attempt === saveAttemptRef.current) setAutoSaveState("error");
    }
  };

  useEffect(() => {
    if (profile?.customDomain) {
      setDomain(profile.customDomain);
    }
  }, [profile?.customDomain]);

  const handleVerify = async () => {
    if (!domain) return;
    setVerifying(true);
    try {
      const res = await fetch("/api/profile/verify-domain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: normalizeDomainInput(domain) })
      });
      const data = await res.json();
      setVerificationResult(data);
    } catch (error) {
      setVerificationResult({ isValid: false, message: t("page.errorVerifyDomain") });
    } finally {
      setVerifying(false);
    }
  };

  const handleUpdateDomain = async (domain: string) => {
    try {
      const resp = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ custom_domain: normalizeDomainInput(domain) }),
      });
      if (!resp.ok) throw new Error('Error domain update');
      const normalizedDomain = normalizeDomainInput(domain);
      setProfile(prev => prev ? { ...prev, customDomain: normalizedDomain } : null);
      setDomain(normalizedDomain);
      setVerificationResult(null);
    } catch (e: any) {
      alert(t("page.errorSaveDomain"));
    }
  };

  const handleOnboardingComplete = async (data: OnboardingCompletionData & { blocks: BlockData[] }) => {
    const managedBlockTypes = new Set(["hero", "github", "social", "metric", "stack"]);
    const nextDisplayName =
      data.linktreeData?.displayName || data.githubData?.name || profile?.displayName || data.username;
    const nextTagline =
      data.linktreeData?.bio || data.githubData?.bio || profile?.tagline || "";
    const nextAvatar =
      data.linktreeData?.avatarUrl || data.githubData?.avatarUrl || profile?.avatarUrl || "";

    // Optimistic update
    setProfile(prev => prev ? {
      ...prev,
      username: data.username,
      displayName: nextDisplayName,
      tagline: nextTagline,
      avatarUrl: nextAvatar,
      accentColor: data.accentColor,
      roles: data.roles,
      layout: data.layout,
      githubHandle: data.githubHandle || prev.githubHandle,
      isOnboardingTestUser: false,
      blocks: data.blocks && data.blocks.length > 0 
        ? data.blocks.map(b => ({ ...b, id: Math.random().toString() }))
        : prev.blocks
    } : null);

    try {
      await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: data.username,
          name: nextDisplayName,
          tagline: nextTagline,
          image: nextAvatar,
          accent_color: data.accentColor,
          roles: data.roles,
          layout: data.layout,
          github_handle: data.githubHandle || null,
          is_onboarding_test_user: false
        }),
      });

      if (data.blocks && data.blocks.length > 0) {
        const existingManagedBlocks = (profile?.blocks || []).filter(block => managedBlockTypes.has(block.type));

        for (const existingBlock of existingManagedBlocks) {
          if (!data.blocks.some(block => block.type === existingBlock.type)) {
            await fetch(`/api/blocks/${existingBlock.id}`, { method: 'DELETE' });
          }
        }

        for (const block of data.blocks) {
          const existingBlock = existingManagedBlocks.find(candidate => candidate.type === block.type);
          const payload = {
            type: block.type,
            order: block.order,
            colSpan: block.col_span,
            rowSpan: block.row_span,
            visible: block.visible,
            data: block.type === 'hero'
              ? {
                  name: block.name,
                  tagline: block.tagline,
                  avatarUrl: block.avatarUrl,
                  status: block.status,
                  location: block.location,
                  description: block.description,
                  roles: block.roles
                }
              : block.type === 'github'
                ? { username: block.username, stats: block.stats, showAdvanced: block.showAdvanced }
                : block.type === 'social'
                  ? { links: block.links }
                  : block.type === 'metric'
                    ? { label: block.label, value: block.value, icon: block.icon }
                    : block.type === 'stack'
                      ? { items: block.items }
                      : block
          };

          await fetch(existingBlock ? `/api/blocks/${existingBlock.id}` : '/api/blocks', {
            method: existingBlock ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
        }

        // Refresh profile after creating blocks to get real IDs
        await fetchProfile();
      }

      localStorage.setItem("huevsite_onboarding_seen", "true");
    } catch (error) {
      console.error('Error saving onboarding data:', error);
    }
  };


  const handleTransferProject = async (email: string) => {
    alert(t("page.transferDisabled"));
    return;
    /*
    if (!profile) return;
    try {
      const resp = await fetch('/api/profile/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      if (!resp.ok) throw new Error('Error transferring');
      alert('Transferido!');
      window.location.reload();
    } catch (e: any) { alert(e.message); }
    */
  };

  // Sync temp profile data when opening modal
  useEffect(() => {
    if (isProfileModalOpen && profile) {
      setTempProfileData({
        username: profile.username || '',
        display_name: profile.displayName || '',
        email: profile.email || '',
        tagline: profile.tagline || '',
        avatarUrl: profile.avatarUrl || '',
        githubHandle: profile.githubHandle || '',
        country: profile.country || '',
        gender: profile.gender || ''
      });
    }
  }, [isProfileModalOpen, profile]);

  // Persist the "Editar Perfil" modal. Returns true on success (modal closes),
  // false on error (modal stays open so the user can retry).
  const handleSaveProfile = async (): Promise<boolean> => {
    setProfile(prev => prev ? {
      ...prev,
      username: tempProfileData.username,
      displayName: tempProfileData.display_name,
      email: tempProfileData.email,
      tagline: tempProfileData.tagline,
      avatarUrl: tempProfileData.avatarUrl,
      country: tempProfileData.country,
      gender: tempProfileData.gender,
      blocks: prev.blocks.map(block =>
        block.type === 'hero'
          ? { ...block, avatarUrl: tempProfileData.avatarUrl || "" }
          : block
      )
    } : null);
    try {
      // email: "" fails z.string().email() and would reject the WHOLE patch —
      // only send it when the user actually typed one.
      const resp = await fetch('/api/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: tempProfileData.username, name: tempProfileData.display_name, tagline: tempProfileData.tagline, image: tempProfileData.avatarUrl, country: tempProfileData.country, gender: tempProfileData.gender, ...(tempProfileData.email ? { email: tempProfileData.email } : {}) }) });
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        alert(data.error || t("page.errorSaveProfile"));
        await fetchProfile();
        return false;
      }
    } catch {
      alert(t("page.errorNetworkSaveProfile"));
      await fetchProfile();
      return false;
    }
    return true;
  };

  useEffect(() => {
    if (!profile || loading || profileLoadFailed || !autoSaveEnabled) { justLoadedRef.current = true; return; }
    const { builderScore, ...content } = profile;
    const currentVersion = JSON.stringify(content);
    // Lo que llega del servidor ya está guardado: es el punto de partida, no un cambio.
    if (justLoadedRef.current) { justLoadedRef.current = false; lastSavedVersionRef.current = currentVersion; return; }
    if (currentVersion === lastSavedVersionRef.current) return;
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      void handleSave(currentVersion);
    }, 2000);
    return () => { if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current); };
  }, [profile, autoSaveEnabled, loading, profileLoadFailed]);

  const markStudio = (ok: boolean) => {
    setStudioSave(ok ? "saved" : "error");
    if (ok) setPreviewKey((key) => key + 1);
  };

  const handleProfileLayout = async (layout: ProfileLayoutMode) => {
    const previous = profile?.profileLayout || "portfolio";
    setProfile((prev) => prev ? { ...prev, profileLayout: layout } : prev);
    setStudioSave("saving");
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile_layout: layout }),
      });
      if (!res.ok) throw new Error("layout");
      markStudio(true);
    } catch {
      setProfile((prev) => prev ? { ...prev, profileLayout: previous } : prev);
      setStudioSave("error");
    }
  };

  const handleLinkBoxStyle = async (style: LinkBoxStyle) => {
    const previous = profile?.linkBoxStyle || "pill";
    setProfile((prev) => prev ? { ...prev, linkBoxStyle: style } : prev);
    setStudioSave("saving");
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ link_box_style: style }),
      });
      if (!res.ok) throw new Error("box");
      markStudio(true);
    } catch {
      setProfile((prev) => prev ? { ...prev, linkBoxStyle: previous } : prev);
      setStudioSave("error");
    }
  };

  const handleStudioBasics = useCallback(async (patch: { displayName: string; tagline: string }) => {
    setStudioSave("saving");
    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        displayName: patch.displayName,
        tagline: patch.tagline,
        blocks: prev.blocks.map((block) =>
          block.type === "hero" ? { ...block, name: patch.displayName, tagline: patch.tagline } : block
        ),
      };
    });
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: patch.displayName, tagline: patch.tagline }),
      });
      const hero = profile?.blocks.find((block) => block.type === "hero");
      if (hero && !hero.id.startsWith("temp-")) {
        await updateBlock({ ...hero, name: patch.displayName, tagline: patch.tagline } as BlockData);
      }
      markStudio(res.ok);
    } catch {
      setStudioSave("error");
    }
  }, [profile?.blocks]);

  const handleStudioReorder = async (orderedIds: string[]) => {
    if (!profile) return;
    const next = applyLinkOrder(profile.blocks, orderedIds);
    setProfile({ ...profile, blocks: next });
    setStudioSave("saving");
    try {
      const res = await fetch("/api/blocks/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next.filter((block) => !block.id.startsWith("temp-")).map((block) => ({ id: block.id, order: block.order }))),
      });
      markStudio(res.ok);
    } catch {
      setStudioSave("error");
    }
  };

  const handleStudioBox = async (block: BlockData, style: LinkBoxStyle | null) => {
    setStudioSave("saving");
    const ok = await updateBlock({ ...block, boxStyle: style });
    markStudio(ok);
  };

  const handleStudioVisible = async (block: BlockData) => {
    setStudioSave("saving");
    const ok = await updateBlock({ ...block, visible: block.visible === false });
    markStudio(ok);
  };


  const toggleNewsletter = async () => {
    if (!profile) return;
    const newVal = !profile.newsletterSubscribed;
    setProfile({ ...profile, newsletterSubscribed: newVal });
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newsletter_subscribed: newVal }),
      });
      if (!res.ok) throw new Error("patch failed");
    } catch (err) {
      console.error("toggleNewsletter failed:", err);
      setProfile({ ...profile, newsletterSubscribed: !newVal });
    }
  };

  if (loading || (!profile && !profileLoadFailed)) {
    return <HuevLoader variant="page" label={t("page.loading")} />;
  }

  if (profileLoadFailed || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] font-display">
        <div className="text-center">
          <p role="alert" className="text-[var(--text-dim)] font-mono text-sm">{t("page.errorLoadProfile")}</p>
          <button
            type="button"
            onClick={() => {
              setProfileLoading(true);
              void fetchProfile();
            }}
            className="mt-4 rounded-lg border border-[var(--border-bright)] bg-[var(--surface2)] px-4 py-2 text-sm font-bold text-[var(--text)]"
          >
            {t("page.retryLoadProfile")}
          </button>
        </div>
      </div>
    );
  }

  const profilePath = `/${profile.username}`;
  const canSeeInsights = isPro || profile.freeTrial?.canUseLastInsightsView === true;
  const isLinksLayout = profile.profileLayout === "links";
  const saveState: SaveState =
    autoSaveState === "saving" || studioSave === "saving" ? "saving" :
    autoSaveState === "error" || studioSave === "error" ? "error" :
    autoSaveState === "saved" || lastSaved || studioSave === "saved" ? "saved" : "idle";
  const designPanel = (
    <DesignPanel
      profile={profile}
      isPro={isPro}
      onColor={handleColorChange}
      onRadius={handleBorderRadiusChange}
      onLayout={handleProfileLayout}
      onGlobalBox={handleLinkBoxStyle}
      onUpgrade={() => setIsUpgradeModalOpen(true)}
    />
  );

  const boardName = (i: number) => profile.boardNames?.[String(i)] || t("page.boardDefaultName", { n: i + 1 });
  const isSelectedPublished = (profile.publishedBoard ?? 0) === selectedBoardIndex;
  const hasOwnMobileOrder = !isLinksLayout && viewMode === "mobile" && hasMobileOrder(boardBlocks);

  return (
    <div className="dashboard-touch flex h-screen flex-col overflow-hidden bg-[var(--bg)] font-display">
      <style dangerouslySetInnerHTML={{
        __html: `:root { --accent: ${profile.accentColor}; --accent-dim: ${profile.accentColor}1f; --btn-border: ${isDarkColor(profile.accentColor) ? 'rgba(255,255,255,0.15)' : 'transparent'}; --dashboard-radius: ${profile.borderRadius || '1.5rem'}; --radius-xl: ${profile.borderRadius || '1.5rem'}; }`
      }} />
      <main ref={mainRef} className="custom-scrollbar relative min-h-0 flex-1 overflow-x-clip overflow-y-auto pb-28 md:pb-0">
        <DashboardBar
          tab={tab}
          onTab={goTab}
          statsLocked={!canSeeInsights}
          saveState={saveState}
          profilePath={profilePath}
          accentColor={profile.accentColor}
          shareButtonRef={dashboardShareButtonRef}
          onShare={openShare}
          onSubmitBuild={() => setSubmitBuild({ blockId: null })}
        />
        {tab === "home" && <ProLine
          profile={profile}
          isPro={isPro}
          claiming={isClaimingTrial}
          onClaim={handleClaimFreeTrial}
          onUpgrade={() => setIsUpgradeModalOpen(true)}
          onOpenStats={() => goTab("stats")}
        />}

        <div className="mx-auto max-w-[1600px] px-4 pb-16 pt-5 md:px-8 md:pt-8 lg:px-10">
          {tab === "home" && (
            <DashboardHome
              profile={profile}
              pulse={pulse}
              visibleBlockCount={visibleBlocks.length}
              onEdit={() => goTab("profile")}
              onAddBlock={(type) => { goTab("profile"); void addBlock(type); }}
              onEditProfile={() => setIsProfileModalOpen(true)}
              onShare={openShare}
              onUpgrade={() => setIsUpgradeModalOpen(true)}
              onScoreInfo={(event) => {
                scoreOpenerRef.current = event.currentTarget;
                setIsScoreInfoOpen(true);
              }}
              onOpenStats={() => goTab("stats")}
              onSubmitBuild={() => setSubmitBuild({ blockId: null })}
            />
          )}
          {tab === "profile" && (
            <div className="flex gap-8">
              <div className="flex min-w-0 flex-1 flex-col gap-5">
                {/* Boards (Pro): hasta 3 versiones del perfil, una publicada */}
                {isPro && (
                  <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-3">
                    <div role="group" aria-label={t("shell.boardsLabel")} className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1 md:flex">
                      {[0, 1, 2].map((i) => {
                        const isSelected = selectedBoardIndex === i;
                        const isPublished = (profile.publishedBoard ?? 0) === i;
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={() => changeScope(() => setSelectedBoardIndex(i))}
                            aria-pressed={isSelected}
                            className={`flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-lg px-3 text-[13px] font-bold transition-colors md:min-h-9 md:max-w-[200px] ${isSelected ? "bg-white/[0.12] text-white" : "text-white/60 hover:text-white active:bg-white/[0.06]"} ${FOCUS_RING}`}
                          >
                            <span className="truncate">{boardName(i)}</span>
                            {isPublished && (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" title={t("page.published")}>
                                <span className="sr-only">{t("page.published")}</span>
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {isSelectedPublished ? (
                      <span className="hidden text-[13px] font-semibold text-white/60 md:inline">{t("page.published")}</span>
                    ) : (
                      <>
                        <p className="text-pretty px-1 text-[13px] text-white/65 md:hidden">{t("boardOptions.isNotLive")}</p>
                        <button
                          type="button"
                          onClick={() => publishBoard(selectedBoardIndex)}
                          disabled={isPublishingBoard}
                          className={`hidden min-h-11 rounded-xl border border-[var(--accent)]/40 px-4 text-[13px] font-bold text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/10 disabled:opacity-50 md:block ${FOCUS_RING}`}
                        >
                          {isPublishingBoard ? t("page.publishing") : t("page.publishThisBoard")}
                        </button>
                      </>
                    )}
                  </div>
                )}

                {/* Agregar y diseño a mano; el resto, en las opciones del board. */}
                <div className="flex items-center gap-2 md:flex-wrap md:gap-2.5">
                  {!isLinksLayout && (
                    <Segmented
                      label={t("shell.viewLabel")}
                      value={viewMode}
                      onChange={setViewMode}
                      options={[
                        { value: "desktop", label: <><LayoutIcon size={15} aria-hidden /> {t("shell.viewGrid")}</> },
                        { value: "mobile", label: <><Smartphone size={15} aria-hidden /> {t("page.mobileOrderToggle")}</> },
                      ]}
                      className="!hidden md:!inline-flex"
                    />
                  )}
                  <div className="hidden flex-1 md:block" />
                  {/* Solo en lg: más chico no entra (la barra tiene el ícono) y desde xl la barra ya lo muestra con texto. */}
                  <button
                    type="button"
                    onClick={() => setSubmitBuild({ blockId: null })}
                    className={`hidden min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 text-[13px] font-bold text-white/80 transition-colors hover:border-white/20 hover:text-white lg:flex xl:hidden ${FOCUS_RING}`}
                  >
                    <Rocket size={15} aria-hidden /> {t("submitBuild.cta")}
                  </button>
                  <div className="min-w-0 flex-1 md:order-1 md:flex-none">
                    <BlockSelector
                      compact
                      onAdd={addBlock}
                      accentColor={profile.accentColor}
                      currentBlockCount={visibleBlocks.length}
                      subscriptionTier={isPro ? "pro" : profile.subscriptionTier}
                      username={profile.username}
                      twitterShareUnlocked={profile.twitterShareUnlocked}
                      extraBlocksFromShare={profile.extraBlocksFromShare}
                      onShareUnlocked={(extraBlocks) => setProfile(prev => prev ? { ...prev, twitterShareUnlocked: true, extraBlocksFromShare: extraBlocks } : null)}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsDesignOpen(true)}
                    className={`flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 text-[13px] font-bold text-white/80 transition-colors hover:border-white/20 hover:text-white active:bg-white/[0.08] ${FOCUS_RING}`}
                  >
                    <Palette size={15} aria-hidden /> <span className="max-[359px]:sr-only">{t("shell.design")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsBoardOptionsOpen(true)}
                    aria-haspopup="dialog"
                    aria-label={t("boardOptions.title")}
                    title={t("boardOptions.title")}
                    className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-white/80 transition-colors hover:border-white/20 hover:text-white active:bg-white/[0.08] md:order-2 ${isPro ? "" : "md:hidden"} ${FOCUS_RING}`}
                  >
                    <MoreHorizontal size={18} aria-hidden />
                  </button>
                </div>

                <TwitterWarning blocks={profile.blocks} onAddTwitter={() => {
                  const socialBlock = profile.blocks.find(b => b.type === 'social');
                  if (socialBlock) setEditingBlock(socialBlock); else addBlock('social');
                }} />

                {isLinksLayout && (
                  <ProfileStudio
                    embedded
                    profile={profile}
                    blocks={profile.blocks.filter((block) => (block.board_index ?? 0) === (profile.publishedBoard ?? 0))}
                    saveState={studioSave}
                    copied={copied}
                    onLayout={handleProfileLayout}
                    onGlobalBox={handleLinkBoxStyle}
                    onBoxStyle={handleStudioBox}
                    onToggleVisible={handleStudioVisible}
                    onReorder={handleStudioReorder}
                    onBasics={handleStudioBasics}
                    onAddProject={(title, link) => addBlock("project", { title, link, description: "" }, { silent: true })}
                    onDeleteProject={(block) => setIsDeletingId(block.id)}
                    onEdit={(block) => setEditingBlock(block)}
                    onEditProfile={() => {
                      const hero = boardBlocks.find((b) => b.type === "hero" && b.visible !== false);
                      if (hero) setEditingBlock(hero); else setIsProfileModalOpen(true);
                    }}
                    onShare={openShare}
                    onCopy={handleCopyUrl}
                    onOpenGrid={() => {}}
                    onOpenStats={() => goTab("stats")}
                    statsLocked={!profile.hasProAccess}
                    previewPath={profilePath}
                    previewKey={previewKey}
                  />
                )}

                {!isLinksLayout && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                      <p className="min-w-0 flex-1 basis-64 text-pretty text-[13px] leading-relaxed text-white/60">
                        {viewMode === "mobile" ? t("page.mobileHint") : t("page.boardHint")}
                        {viewMode === "mobile" && !hasOwnMobileOrder && <span className="hidden md:inline"> {t("page.mobileFollowsDesktop")}</span>}
                      </p>
                      {hasOwnMobileOrder && (
                        <button
                          type="button"
                          onClick={resetMobileOrder}
                          className={`hidden min-h-11 rounded-xl border border-white/15 px-3.5 text-[13px] font-bold text-white/70 transition-colors hover:border-white/30 hover:text-white md:block ${FOCUS_RING}`}
                        >
                          {t("page.mobileReset")}
                        </button>
                      )}
                      {viewMode === "desktop" && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setViewMode("mobile")}
                            className={`flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-3.5 text-[13px] font-bold text-white/70 transition-colors hover:border-white/30 hover:text-white active:bg-white/[0.06] md:hidden ${FOCUS_RING}`}
                          >
                            <Smartphone size={15} aria-hidden /> {t("page.mobileOrderToggle")}
                          </button>
                          <button
                            type="button"
                            onClick={undoLayout}
                            disabled={layoutHistorySize === 0}
                            className={`min-h-11 rounded-xl border border-white/15 px-3.5 text-[13px] font-bold text-white/70 transition-colors hover:border-white/30 hover:text-white active:bg-white/[0.06] disabled:pointer-events-none disabled:opacity-35 ${FOCUS_RING}`}
                          >
                            {t("page.undoLayout")}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* La salida si el guardado falla: sin esto no se puede cambiar de board. */}
                    {mobileDirty && autoSaveState === "error" && (
                      <div role="alert" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl border border-red-400/30 bg-red-500/10 px-4 py-2">
                        <p className="text-pretty text-[13px] text-red-100">{t("page.mobileUnsaved")}</p>
                        <button type="button" onClick={discardMobileOrder} className={`min-h-11 rounded-xl px-3 text-[13px] font-bold text-white transition-colors hover:bg-white/[0.08] active:bg-white/[0.14] ${FOCUS_RING}`}>
                          {t("page.mobileDiscard")}
                        </button>
                      </div>
                    )}

                    {viewMode === "mobile" && (
                      <MobileBoardEditor
                        // Otro board es otro contenido: no arrastra el scroll ni los paneles abiertos.
                        key={selectedBoardIndex}
                        profile={profile}
                        blocks={sortForMobile(visibleBlocks)}
                        typeLabels={BLOCK_TYPE_LABELS}
                        onDragEnd={handleMobileDragEnd}
                        onStep={handleMobileStep}
                        sensors={sensors}
                        onEdit={(block) => setEditingBlock(block)}
                        onViewChange={isPro ? handleViewChange : undefined}
                        onDeleteProject={(id) => setIsDeletingId(id)}
                        onSubmitBuild={(id) => setSubmitBuild({ blockId: id })}
                      />
                    )}

                    {viewMode === "desktop" && (
                      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                        <SortableContext items={visibleBlocks.map(b => b.id)} strategy={rectSortingStrategy}>
                          <div className="dashboard-board-grid huevsite-grid min-h-[560px] rounded-[calc(var(--dashboard-radius)+0.5rem)] border border-dashed border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.02),rgba(255,255,255,0.008))] p-3 sm:p-6 lg:p-8">
                            {visibleBlocks.length === 0 ? (
                              <div className="col-span-full flex flex-col items-center justify-center py-16 text-center text-sm font-bold uppercase tracking-widest text-white/25 md:py-40">
                                <Plus className="mb-4 opacity-40" size={36} />
                                {t("page.addFirstBlock")}
                              </div>
                            ) : (
                              visibleBlocks.map((block) => (
                                <SortableBlock
                                  key={block.id}
                                  id={block.id}
                                  block={block}
                                  onRemove={(id) => setIsDeletingId(id)}
                                  onEdit={(b) => setEditingBlock(b)}
                                  onResize={(id, colSpan, rowSpan) => {
                                    rememberLayout();
                                    updateBlock({ ...block, col_span: colSpan, row_span: rowSpan });
                                  }}
                                  onHide={isPro ? hideBlock : undefined}
                                  onSubmitBuild={block.type === "project" ? () => setSubmitBuild({ blockId: block.id }) : undefined}
                                >
                                  {renderBlockContent(block)}
                                </SortableBlock>
                              ))
                            )}
                          </div>
                        </SortableContext>
                      </DndContext>
                    )}

                    {isPro && hiddenBlocks.length > 0 && (
                      <section className="rounded-[22px] border border-dashed border-white/10 bg-white/[0.015] p-4">
                        <h3 className="mb-3 flex items-center gap-2 text-[13px] font-bold text-white/70">
                          <EyeOff size={14} aria-hidden /> {t("page.hiddenBlocks")} <span className="tabular-nums text-white/55">{hiddenBlocks.length}</span>
                        </h3>
                        <div className="flex flex-wrap gap-2">
                          {hiddenBlocks.map((block) => (
                            <div key={block.id} className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.03] py-1 pl-3 pr-1">
                              <span className="mr-1 text-[13px] font-semibold text-white/65">{BLOCK_TYPE_LABELS[block.type] || block.type}</span>
                              <button type="button" onClick={() => restoreBlock(block.id)} className={`flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-[13px] font-bold text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white active:bg-white/[0.12] md:min-h-9 ${FOCUS_RING}`}>
                                <Eye size={13} /> {t("page.show")}
                              </button>
                              {block.type === "project" && (
                                <button type="button" onClick={() => setIsDeletingId(block.id)} aria-label={t("page.deleteProject")} className={`grid h-11 w-11 place-items-center rounded-lg text-red-400 transition-colors hover:bg-red-500/10 active:bg-red-500/20 md:h-9 md:w-9 ${FOCUS_RING}`}>
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </section>
                    )}
                  </>
                )}

                <SponsoredSlot placement="dashboard_footer" variant="banner" className="mb-24 mt-4" />
              </div>

            </div>
          )}

          {tab === "stats" && (
            <StatsTab
              profile={profile}
              canSeeInsights={canSeeInsights}
              insights={
                <InsightsTab
                  accentColor={profile.accentColor}
                  blocks={profile.blocks}
                  subscriptionTier={profile.subscriptionTier}
                  onOptimizeBoard={() => goTab("profile")}
                  onLastTrialViewConsumed={() => {
                    setProfile((prev) => prev ? {
                      ...prev,
                      freeTrial: prev.freeTrial ? { ...prev.freeTrial, canUseLastInsightsView: false } : prev.freeTrial,
                      freeTrialLastInsightsViewedAt: new Date().toISOString(),
                      hasProAccess: false,
                    } : prev);
                  }}
                />
              }
              claiming={isClaimingTrial}
              onClaimTrial={!isPro && profile.freeTrial?.eligible ? handleClaimFreeTrial : undefined}
              onUpgrade={() => setIsUpgradeModalOpen(true)}
              onScoreInfo={(event) => {
                scoreOpenerRef.current = event.currentTarget;
                setIsScoreInfoOpen(true);
              }}
            />
          )}

          {tab === "settings" && (
            <SettingsTab
              profile={profile}
              isPro={isPro}
              initialSection={settingsSection}
              domainCard={
                <DomainConnectionCard
                  domain={domain}
                  currentDomain={profile.customDomain}
                  domainGuide={domainGuide}
                  verifying={verifying}
                  verificationResult={verificationResult}
                  onDomainChange={(value) => { setDomain(value); setVerificationResult(null); }}
                  onSave={() => handleUpdateDomain(domain)}
                  onVerify={handleVerify}
                />
              }
              referrals={<ReferralDashboard profile={profile} />}
              onUpgrade={() => setIsUpgradeModalOpen(true)}
              onEditAccount={() => setIsProfileModalOpen(true)}
              onLinktree={() => setIsLinktreeRefactorOpen(true)}
              onLogout={handleLogout}
              onMcp={() => setIsMcpOpen(true)}
              onNewsletter={toggleNewsletter}
              onFeedback={() => setIsFeedbackOpen(true)}
              onDeleteAccount={() => setIsDeleteAccountOpen(true)}
            />
          )}
        </div>
      </main>

      <MobileTabBar tab={tab} onTab={goTab} statsLocked={!canSeeInsights} accentColor={profile.accentColor} saveState={saveState} />

      {isBoardOptionsOpen && (
        <BoardOptionsSheet
          accentColor={profile.accentColor}
          board={isPro ? {
            name: boardName(selectedBoardIndex),
            defaultName: t("page.boardDefaultName", { n: selectedBoardIndex + 1 }),
            published: isSelectedPublished,
            publishing: isPublishingBoard,
            onPublish: () => publishBoard(selectedBoardIndex),
            onRename: (name) => renameBoard(selectedBoardIndex, name),
          } : undefined}
          view={isLinksLayout ? undefined : { mode: viewMode, onChange: setViewMode }}
          onResetMobileOrder={hasOwnMobileOrder ? resetMobileOrder : undefined}
          onSubmitBuild={() => setSubmitBuild({ blockId: null })}
          onClose={() => setIsBoardOptionsOpen(false)}
        />
      )}

      {/* Diseño en pantallas chicas: cajón desde la derecha */}
      <AnimatePresence>
        {isDesignOpen && (
          <div className="fixed inset-0 z-[220]">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setIsDesignOpen(false)} />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="absolute inset-y-0 right-0 flex w-[min(340px,92vw)] flex-col border-l border-white/10 bg-[#0b0b0c]"
              aria-label={t("shell.design")}
            >
              <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
                <h2 className="text-[15px] font-extrabold tracking-tight text-white">{t("shell.design")}</h2>
                <button type="button" onClick={() => setIsDesignOpen(false)} aria-label={t("shell.closeDesign")} className="grid h-11 w-11 place-items-center rounded-lg text-white/50 hover:bg-white/[0.06] hover:text-white">
                  <X size={16} />
                </button>
              </div>
              <div className="custom-scrollbar flex-1 overflow-y-auto p-5">{designPanel}</div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {editingBlock && (
        <BlockEditorModal 
          block={editingBlock} 
          isOpen={!!editingBlock} 
          onClose={() => setEditingBlock(null)} 
          onSave={updateBlock}
          onRequestDelete={editingBlock.type === "project" ? () => {
            const id = editingBlock.id;
            setEditingBlock(null);
            setIsDeletingId(id);
          } : undefined}
          accentColor={profile?.accentColor || "#C8FF00"} 
        />
      )}
      <FeedbackModal isOpen={isFeedbackOpen} onClose={() => setIsFeedbackOpen(false)} />
      <McpAccessModal isOpen={isMcpOpen} onClose={() => setIsMcpOpen(false)} />
      <OnboardingModal 
        isOpen={isOnboardingOpen} 
        onClose={() => { 
          localStorage.setItem("huevsite_onboarding_seen", "true"); 
          setIsOnboardingOpen(false); 
        }} 
        username={profile.username}
        displayName={profile.displayName}
        tagline={profile.tagline}
        avatarUrl={profile.avatarUrl}
        githubData={profile.githubHandle ? {
          username: profile.githubHandle,
          avatarUrl: profile.avatarUrl || "",
          name: profile.displayName,
          bio: profile.tagline || "",
          publicRepos: 0,
          followers: 0,
          topLanguages: [],
          topRepos: [],
        } as GitHubData : null}
        initialColor={profile.accentColor}
        initialLayout={(profile.layout as LayoutOption | null) || null}
        initialRoles={(profile.roles as Role[] | null) || []}
        onComplete={handleOnboardingComplete}
      />
      {(() => {
        const deletingBlock = profile.blocks.find((block) => block.id === isDeletingId);
        const deletingProject = deletingBlock?.type === "project";
        const projectTitle = deletingProject && "title" in deletingBlock ? deletingBlock.title : "";
        return (
          <ConfirmDeleteDialog
            open={!!isDeletingId}
            title={deletingProject ? t("page.deleteProjectConfirmTitle") : t("page.deleteBlockConfirmTitle")}
            body={deletingProject
              ? t("page.deleteProjectConfirmBody", { title: projectTitle || t("page.deleteProjectFallback") })
              : t("page.actionCannotBeUndone")}
            cancelLabel={t("page.cancel")}
            confirmLabel={deletingProject ? t("page.deleteProject") : t("page.delete")}
            pending={isDeletePending}
            onCancel={() => {
              if (!isDeletePending) setIsDeletingId(null);
            }}
            onConfirm={confirmDeleteBlock}
          />
        );
      })()}
      <ProfileEditModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        accentColor={profile.accentColor}
        data={tempProfileData}
        setData={setTempProfileData}
        onSave={handleSaveProfile}
      />
      <ScoreInfoModal isOpen={isScoreInfoOpen} onClose={() => setIsScoreInfoOpen(false)} returnFocusRef={scoreOpenerRef} accentColor={profile.accentColor} profileId={profile.id} score={profile.builderScore} isOwner onDashboardLink={goTab} />
      <DeleteAccountModal
        isOpen={isDeleteAccountOpen}
        onClose={() => {
          if (!isDeletingAccount) {
            setIsDeleteAccountOpen(false);
          }
        }}
        accentColor={profile.accentColor}
        onConfirm={handleDeleteAccount}
        isDeleting={isDeletingAccount}
      />
      <LinktreeRefactorModal
        isOpen={isLinktreeRefactorOpen}
        onClose={() => {
          if (!isRefactoringFromLinktree) {
            setIsLinktreeRefactorOpen(false);
          }
        }}
        accentColor={profile.accentColor}
        aiCredits={profile.aiCredits ?? 0}
        isSubmitting={isRefactoringFromLinktree}
        onConfirm={handleLinktreeRefactor}
      />
      {isUpgradeModalOpen && (
        <UpgradeModal
          isOpen={isUpgradeModalOpen}
          onClose={() => setIsUpgradeModalOpen(false)}
          accentColor={profile.accentColor}
          freeTrial={profile.freeTrial}
          onClaimTrial={profile.freeTrial?.eligible ? handleClaimFreeTrial : undefined}
          isClaimingTrial={isClaimingTrial}
        />
      )}

      <LaunchOnHuevsiteModal
        open={!!submitBuild && !isOnboardingOpen && !showBlockChooser}
        onClose={() => setSubmitBuild(null)}
        blocks={profile.blocks}
        initialBlockId={submitBuild?.blockId}
        initialTarget={submitBuild?.target}
        atBlockLimit={publishedVisibleBlocks.length >= (isPro ? MAX_PRO_BLOCKS : MAX_FREE_BLOCKS + (profile.extraBlocksFromShare || 0))}
        onCreateProject={createProjectForLaunch}
        onEditProject={(project) => { setSubmitBuild(null); goTab("profile"); setEditingBlock(project); }}
        accentColor={profile.accentColor}
      />

      <Celebrations profile={profile} onShare={() => openShare()} />

      <ShareProfileModal
        isOpen={isShareProfileOpen}
        onClose={() => { setIsShareProfileOpen(false); setShareCelebrate(false); }}
        returnFocusRef={shareOpenerRef}
        url={profileShareUrl(profile.username)}
        username={profile.username}
        displayName={profile.displayName}
        accentColor={profile.accentColor}
        message={t("page.shareMessage")}
        celebrate={shareCelebrate}
      />

      <ProFeatureTour
        isOpen={isProTourOpen}
        onClose={() => setIsProTourOpen(false)}
        accentColor={profile.accentColor}
        onFinish={() => {
          setIsProTourOpen(false);
          goTab("stats");
        }}
      />

      {/* Trial expired: let user choose which blocks to keep.
          Counts only VISIBLE blocks — hidden ones already resolved a past chooser,
          otherwise the modal would reappear on every session forever. */}
      {showBlockChooser && (
        <TrialExpiredBlockChooser
          blocks={publishedVisibleBlocks}
          extraBlocksFromShare={profile.extraBlocksFromShare || 0}
          accentColor={profile.accentColor}
          onConfirm={handleBlockChooserConfirm}
          onUpgrade={() => {
            setBlockChooserResolved(true);
            setIsUpgradeModalOpen(true);
          }}
        />
      )}

      {!isProTourOpen && !submitBuild && <TestimonialNudgeToast username={profile.username} />}
    </div>
  );
}
