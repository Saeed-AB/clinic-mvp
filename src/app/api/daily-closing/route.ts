import { todayAden } from "@/lib/domain/dates";
import { handler } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** الإقفال اليومي حسب الدور */
export const GET = handler(
  async ({ repo, search, actor }) =>
    repo.getDailyClosing(
      actor.role === "admin" ? search.get("date") || todayAden() : todayAden(),
      search.get("clinicId") || undefined,
      search.get("doctorId") || undefined,
    ),
  { action: "closing.view" },
);
