import { adminQuery } from "../doctor/gateway";

export default adminQuery({
  name: "admin/listClinics",
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("clinics").take(500);
    const clinics = [];
    for (const c of rows) {
      const linked = await ctx.db
        .query("doctors")
        .withIndex("byClinicId", (q) => q.eq("clinicId", c._id))
        .collect();
      clinics.push({ clinicId: c._id, name: c.name, doctorCount: linked.length });
    }
    return { ok: true as const, clinics };
  },
});
