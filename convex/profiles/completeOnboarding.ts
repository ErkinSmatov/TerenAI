import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation } from "../_generated/server";
import { profilesFields } from "../tables/profiles";
import { Doc } from "../_generated/dataModel";
import logError from "@/lib/utils/logError";
import { recordWeightEntry } from "../utils/recordWeightEntry";

const completeOnboarding = mutation({
  args: {
    data: profilesFields.data,
    targets: profilesFields.targets,
  },
  handler: async (ctx, args): Promise<null> => {
    try {
      const userId = await getAuthUserId(ctx);
      if (userId === null) throw new Error("Unauthorized");

      const profile = await ctx.db
        .query("profiles")
        .withIndex("byUserId", (q) => q.eq("userId", userId))
        .first();
      if (!profile) throw new Error("Profile not found");

      const patch: Partial<Doc<"profiles">> = {
        hasCompletedOnboarding: true,
        ...args,
      };

      await ctx.db.patch(profile._id, patch);

      // Начальная запись истории веса (D-01).
      if (args.data !== undefined) {
        await recordWeightEntry(ctx, userId, args.data.weight, Date.now());
      }

      return null;
    } catch (error) {
      logError("completeOnboarding error", error);
      throw error;
    }
  },
});

export default completeOnboarding;
