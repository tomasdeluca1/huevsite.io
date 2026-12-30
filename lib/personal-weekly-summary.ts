import { currentLaunchWeek } from "@/lib/launch-week";
import { formatLaunchDate, weeklyLaunchQuota, type LaunchSlot } from "@/lib/launch-limit";
import { hasPaidProBadge, hasProAccess } from "@/lib/pro-access";
import {
  artDateKey,
  isPersonalSummaryWindowOpen,
  proFundadorCheckoutUrl,
  shouldIncludeProFundadorOffer,
  withPersonalSummaryUtm,
} from "@/lib/pro-fundador";
import { isEmailSuppressed } from "@/lib/email-suppression";

export const PERSONAL_SUMMARY_OWNER_USERNAMES = new Set(["tomidelu", "studio"]);
export const PERSONAL_SUMMARY_BOT_DOMAIN = "mail.grokbot.com";
export const PERSONAL_SUMMARY_ACTIVE_DAYS = 30;

export type PersonalSummaryProfile = {
  id: string;
  username: string | null;
  name: string | null;
  community_digest_unsubscribed?: boolean | null;
  is_onboarding_test_user?: boolean | null;
  subscription_tier?: string | null;
  pro_since?: string | null;
  is_lifetime?: boolean | null;
  referral_reward_expires_at?: string | null;
  free_trial_ends_at?: string | null;
};

export type PersonalSummaryAuthUser = {
  id: string;
  email?: string | null;
  last_sign_in_at?: string | null;
};

export type PersonalSummarySkipReason =
  | "no_email"
  | "no_profile"
  | "inactive"
  | "unsubscribed"
  | "suppressed"
  | "bot"
  | "test_account"
  | "owner";

export function isBotEmail(email: string | null | undefined): boolean {
  const value = (email || "").trim().toLowerCase();
  return value.endsWith(`@${PERSONAL_SUMMARY_BOT_DOMAIN}`);
}

export function isOwnerUsername(username: string | null | undefined): boolean {
  return PERSONAL_SUMMARY_OWNER_USERNAMES.has((username || "").trim().toLowerCase());
}

export function signedInWithinDays(lastSignInAt: string | null | undefined, now: Date, days = PERSONAL_SUMMARY_ACTIVE_DAYS): boolean {
  if (!lastSignInAt) return false;
  const at = Date.parse(lastSignInAt);
  if (!Number.isFinite(at)) return false;
  return now.getTime() - at <= days * 24 * 60 * 60 * 1000;
}

export function personalSummarySkipReason(input: {
  user: PersonalSummaryAuthUser;
  profile: PersonalSummaryProfile | null | undefined;
  suppressed: Set<string>;
  now: Date;
}): PersonalSummarySkipReason | null {
  const email = (input.user.email || "").trim();
  if (!email) return "no_email";
  if (!input.profile?.username) return "no_profile";
  if (!signedInWithinDays(input.user.last_sign_in_at, input.now)) return "inactive";
  if (input.profile.community_digest_unsubscribed) return "unsubscribed";
  if (isEmailSuppressed(input.suppressed, email)) return "suppressed";
  if (isBotEmail(email)) return "bot";
  if (input.profile.is_onboarding_test_user) return "test_account";
  if (isOwnerUsername(input.profile.username)) return "owner";
  return null;
}

export function isPaidProRecipient(profile: PersonalSummaryProfile): boolean {
  return !!profile.is_lifetime || hasPaidProBadge(profile);
}

export type BotwBlock =
  | { kind: "competing"; title: string; votes: number }
  | { kind: "can_launch" }
  | { kind: "next_launch"; dateLabel: string };

export function botwBlockFor(input: {
  launch: { title: string; votes: number } | null;
  launches: LaunchSlot[];
  isPro: boolean;
  now: Date;
}): BotwBlock {
  if (input.launch) return { kind: "competing", title: input.launch.title, votes: input.launch.votes };
  const quota = weeklyLaunchQuota(input.launches, { isPro: input.isPro, now: input.now });
  if (!quota.blockedBy) return { kind: "can_launch" };
  const next = quota.nextAvailableAt || quota.startsAt;
  return { kind: "next_launch", dateLabel: formatLaunchDate(next, "es") };
}

export function personalSummarySubject(visits7d: number): string {
  if (visits7d <= 0) return "Tu semana en huevsite";
  return `Tu semana en huevsite: ${visits7d} visitas`;
}

export type PersonalSummaryEmailModel = {
  name: string;
  username: string;
  visits7d: number;
  visits30d: number;
  botw: BotwBlock;
  includeOffer: boolean;
  profileUrl: string;
  zeroVisitsUrl: string;
  launchUrl: string;
  offerUrl: string;
  unsubscribeUrl: string;
};

export function buildPersonalSummaryEmailModel(input: {
  siteUrl: string;
  name: string;
  username: string;
  visits7d: number;
  visits30d: number;
  botw: BotwBlock;
  includeOffer: boolean;
  unsubscribeUrl: string;
}): PersonalSummaryEmailModel {
  return {
    name: input.name,
    username: input.username,
    visits7d: input.visits7d,
    visits30d: input.visits30d,
    botw: input.botw,
    includeOffer: input.includeOffer,
    profileUrl: withPersonalSummaryUtm(input.siteUrl, `/${input.username}`, "perfil"),
    zeroVisitsUrl: withPersonalSummaryUtm(input.siteUrl, `/${input.username}`, "sin_visitas"),
    launchUrl: withPersonalSummaryUtm(input.siteUrl, "/feed", "postular"),
    offerUrl: proFundadorCheckoutUrl(input.siteUrl, "oferta"),
    unsubscribeUrl: input.unsubscribeUrl,
  };
}

export function personalSummaryWeekKey(now = new Date()): string {
  return artDateKey(now);
}

export function personalSummaryCronDecision(input: {
  now: Date;
  enabled: boolean;
  dryRun: boolean;
  testEmail: string | null;
  force: boolean;
}): { run: boolean; send: boolean; reason?: string } {
  if (input.dryRun || input.testEmail) return { run: true, send: !!input.testEmail };
  if (!input.enabled) return { run: false, send: false, reason: "flag_off" };
  if (!input.force && !isPersonalSummaryWindowOpen(input.now)) {
    return { run: false, send: false, reason: "outside_experiment_window" };
  }
  return { run: true, send: true };
}

export function launchIsProForQuota(profile: PersonalSummaryProfile): boolean {
  return profile.subscription_tier === "pro" || !!profile.pro_since;
}

export { currentLaunchWeek, hasProAccess, shouldIncludeProFundadorOffer };
