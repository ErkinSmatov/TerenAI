import { defineTable } from "convex/server";
import { v } from "convex/values";

export const bloodPressureReadingsFields = {
  userId: v.id("users"),
  systolic: v.number(),
  diastolic: v.number(),
  pulse: v.optional(v.number()),
  // Фаза 79, D-05: время измерения, мс UTC. Шаг 1 — optional, бэкфилл
  // backfillBloodPressureRecordedAt из _creationTime; обязательным становится
  // в плане 11 после миграции prod. Читать через getBloodPressureTime().
  recordedAt: v.optional(v.number()),
};

export const bloodPressureReadings = defineTable(bloodPressureReadingsFields)
  .index("byUserId", ["userId"])
  .index("byUserIdAndRecordedAt", ["userId", "recordedAt"]);
