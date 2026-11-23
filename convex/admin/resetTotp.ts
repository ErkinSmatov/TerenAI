import { v } from "convex/values";
import { adminMutation, writeAudit } from "../doctor/gateway";

// Вызывается только после ручной проверки личности врача (D-06): в UI это
// подтверждается отдельным текстом. Следующий вход ведёт на настройку 2FA заново.
export default adminMutation({
  name: "admin/resetTotp",
  args: { doctorId: v.id("doctors") },
  handler: async (ctx, args) => {
    const doctor = await ctx.db.get(args.doctorId);
    if (doctor === null) return { ok: false as const, code: "not_found" as const };
    if (doctor.origin !== "web") return { ok: false as const, code: "not_web_doctor" as const };
    const totps = await ctx.db
      .query("doctorTotp")
      .withIndex("byUserId", (q) => q.eq("userId", doctor.userId))
      .collect();
    for (const t of totps) await ctx.db.delete(t._id);
    const sessions = await ctx.db
      .query("doctorSessions")
      .withIndex("byUserId", (q) => q.eq("userId", doctor.userId))
      .collect();
    for (const s of sessions) await ctx.db.delete(s._id);
    await writeAudit(ctx, {
      event: "totp_reset",
      actorUserId: ctx.gate.userId,
      targetUserId: doctor.userId,
    });
    return { ok: true as const };
  },
});
