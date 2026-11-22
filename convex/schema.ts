import { authTables } from "@convex-dev/auth/server";
import { defineSchema } from "convex/server";
import { accessLogs } from "./tables/accessLogs";
import { aggregateRecalcQueue } from "./tables/aggregateRecalcQueue";
import { badges } from "./tables/badges";
import { bloodPressureReadings } from "./tables/bloodPressureReadings";
import { dailyAggregates } from "./tables/dailyAggregates";
import { doctors } from "./tables/doctors";
import { favoriteMeals } from "./tables/favoriteMeals";
import { foods } from "./tables/foods";
import { glucoseReadings } from "./tables/glucoseReadings";
import { meals } from "./tables/meals";
import { mealItems } from "./tables/mealItems";
import { movementData } from "./tables/movementData";
import { observerLinks } from "./tables/observerLinks";
import { profiles } from "./tables/profiles";
import { pushTokens } from "./tables/pushTokens";
import { weightEntries } from "./tables/weightEntries";

export default defineSchema({
  ...authTables,
  accessLogs,
  aggregateRecalcQueue,
  badges,
  bloodPressureReadings,
  dailyAggregates,
  doctors,
  favoriteMeals,
  foods,
  glucoseReadings,
  meals,
  mealItems,
  movementData,
  observerLinks,
  profiles,
  pushTokens,
  weightEntries,
});
