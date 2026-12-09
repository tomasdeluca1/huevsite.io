/** Query param and cookie that carry an explicit newsletter opt-in through login. */
export const NEWSLETTER_OPT_IN_PARAM = "newsletter";
export const NEWSLETTER_OPT_IN_VALUE = "1";
export const NEWSLETTER_OPT_IN_COOKIE = "huevsite_newsletter_opt_in";

/** Only the exact checkbox value counts. Anything else stays opted out. */
export function newsletterOptInRequested(value: string | null | undefined): boolean {
  return value === NEWSLETTER_OPT_IN_VALUE;
}

/**
 * New profiles are opted out unless this signup checked the box.
 * Existing rows are not touched here: the column default change lives in SQL
 * and does not rewrite current values.
 */
export function newsletterSubscribedForNewProfile(optedIn: boolean): boolean {
  return optedIn === true;
}
