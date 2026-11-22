import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation } from "../_generated/server";
import { v } from "convex/values";
import { mealsFields } from "../tables/meals";
import { partial } from "convex-helpers/validators";
import logError from "@/lib/utils/logError";
import { getMealTime } from "@/lib/meals/getMealTime";
import { scheduleRecalcForTimes } from "../aggregates/scheduleDayRecalc";

// eatenAt исключён: дата приёма задаётся только при создании и проходит
// resolveEatenAt (D-07), иначе клиент обошёл бы проверку будущей даты.
const {
  userId,
  totalMacros,
  totalNutrients,
  eatenAt,
  ...updatableFields
} = mealsFields;

const updateMeal = mutation({
  args: {
    id: v.id("meals"),
    meal: v.object(partial(updatableFields)),
  },
  handler: async (ctx, { id, meal }): Promise<null> => {
    try {
      const userId = await getAuthUserId(ctx);
      if (userId === null) throw new Error("Unauthorized");

      const existingMeal = await ctx.db.get(id);
      if (!existingMeal) throw new Error("Not found");
      if (existingMeal.userId !== userId) throw new Error("Forbidden");

      await ctx.db.patch(id, meal);
      // eatenAt не меняется этой мутацией, день один. При появлении смены
      // eatenAt пересчитывать и старый, и новый день.
      await scheduleRecalcForTimes(ctx, existingMeal.userId, [
        getMealTime(existingMeal),
      ]);
      return null;
    } catch (error) {
      logError("updateMeal error", error);
      throw error;
    }
  },
});

export default updateMeal;
