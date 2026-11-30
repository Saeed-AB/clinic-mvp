import { todayAden } from "@/lib/domain/dates";
import { handler } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** الإقفال اليومي للمدير فقط */
export const GET = handler(
  async ({ repo, search }) => repo.getDailyClosing(search.get("date") || todayAden()),
  { action: "closing.view" },
);
