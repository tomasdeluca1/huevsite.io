export function insightsVisitorsCsv(points: readonly { date: string; count: number }[], granularity: "day" | "hour"): string {
  const dateFormat = granularity === "hour"
    ? /^\d{4}-\d{2}-\d{2}T\d{2}:00:00\.000Z$/
    : /^\d{4}-\d{2}-\d{2}$/;
  const rows = points
    .filter(({ date, count }) => dateFormat.test(date) && Number.isSafeInteger(count) && count >= 0)
    .map(({ date, count }) => `${date},${count}`);
  return [`${granularity === "hour" ? "hour_utc" : "date_utc"},unique_visitors`, ...rows, ""].join("\r\n");
}
