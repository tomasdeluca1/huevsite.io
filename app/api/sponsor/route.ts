import { NextResponse } from "next/server";
import { currentLaunchWeek } from "@/lib/launch-week";
import { getWeekSponsor } from "@/lib/sponsor-bookings";

export const dynamic = "force-dynamic";

// Public creative only: getWeekSponsor selects the current week's paid booking.
export async function GET() {
  try {
    const sponsor = await getWeekSponsor(currentLaunchWeek());
    return NextResponse.json({ sponsor });
  } catch {
    return NextResponse.json({ sponsor: null }, { status: 503 });
  }
}
