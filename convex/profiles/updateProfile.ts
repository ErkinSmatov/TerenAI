import { partial } from "convex-helpers/validators";
import { mutation } from "../_generated/server";
import { profilesFields } from "../tables/profiles";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import logError from "@/lib/utils/logError";
import { isValidTimezoneOffset } from "@/lib/aggregates/dayKey";
import { shouldRecordWeight } from "@/lib/weights/weightEntryRules";
import { recordWeightEntry } from "../utils/recordWeightEntry";

const updateProfile = mutation({
  args: { profile: v.object(partial(profilesFields)) },
  handler: async (ctx, args) => {
    try {
      const userId = await getAuthUserId(ctx);
      if (userId === null) throw new Error("Unauthorized");

      const profile = await ctx.db
        .query("profiles")
        .filter((q) => q.eq(q.field("userId"), userId))
        .first();
      if (!profile) throw new Error("Profile not found");

      const { timezoneOffsetMinutes } = args.profile;
      if (
        timezoneOffsetMinutes !== undefined &&
        !isValidTimezoneOffset(timezoneOffsetMinutes)
      ) {
        throw new Error("Invalid timezone offset");
      }

      // D-01: история веса пишется на сервере, чтобы старые клиенты тоже
      // попадали в неё. Время записи — серверное.
      const nextWeight = args.profile.data?.weight;
      if (
        nextWeight !== undefined &&
        shouldRecordWeight({
          previous: profile.data?.weight,
          next: nextWeight,
          hasWeightUpdatedAt: args.profile.weightUpdatedAt !== undefined,
        })
      ) {
        await recordWeightEntry(ctx, userId, nextWeight, Date.now());
      }

      await ctx.db.patch(profile._id, args.profile);
      return null;
    } catch (error) {
      logError("updateProfile error", error);
      throw error;
    }
  },
});

export default updateProfile;
