export const FREE_TRIAL_DAYS = 7;

export function getFreeTrialEnd(start: Date): Date {
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + FREE_TRIAL_DAYS);
  return end;
}
