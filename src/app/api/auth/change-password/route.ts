import { handler, parseBody } from "@/lib/server/http";
import { changePasswordSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** أي مستخدم يغيّر كلمة مروره بنفسه، بعد تأكيد كلمة المرور الحالية */
export const POST = handler(async ({ req, repo, actor }) => {
  const { currentPassword, newPassword } = await parseBody(req, changePasswordSchema);
  await repo.changeOwnPassword(actor, currentPassword, newPassword);
  return { changed: true };
});
