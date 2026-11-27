import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation } from "../_generated/server";
import { internal } from "../_generated/api";
import { PURGE_BATCH, purgeBatch, type PurgeTarget } from "./purgeUserRows";
import type { Doc, Id } from "../_generated/dataModel";
import logError from "@/lib/utils/logError";

const deleteUser = mutation({
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      throw new Error("Unauthorized");
    }

    // Номер нужен до удаления: сам документ удаляется в самом конце.
    const user = await ctx.db.get(userId);

    const profiles = await ctx.db
      .query("profiles")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .collect();
    for (const profile of profiles) {
      await ctx.db.delete(profile._id);
    }

    // Фото делится между meals и favoriteMeals — удаляем каждый файл один раз.
    const deletedStorageIds = new Set<Id<"_storage">>();
    const deleteStorageOnce = async (storageId: Id<"_storage">) => {
      if (deletedStorageIds.has(storageId)) return;
      deletedStorageIds.add(storageId);
      try {
        await ctx.storage.delete(storageId);
      } catch (error) {
        logError("deleteUser storage delete error", error);
      }
    };

    const meals = await ctx.db
      .query("meals")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .collect();

    for (const meal of meals) {
      const mealItems = await ctx.db
        .query("mealItems")
        .withIndex("byMealId", (q) => q.eq("mealId", meal._id))
        .collect();

      for (const item of mealItems) {
        await ctx.db.delete(item._id);
      }

      if (meal.photoStorageId) {
        await deleteStorageOnce(meal.photoStorageId);
      }

      await ctx.db.delete(meal._id);
    }

    const favorites = await ctx.db
      .query("favoriteMeals")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .collect();
    for (const favorite of favorites) {
      if (favorite.photoStorageId) {
        await deleteStorageOnce(favorite.photoStorageId);
      }
      await ctx.db.delete(favorite._id);
    }

    const glucoseReadings = await ctx.db
      .query("glucoseReadings")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .collect();
    for (const reading of glucoseReadings) {
      await ctx.db.delete(reading._id);
    }

    const bloodPressureReadings = await ctx.db
      .query("bloodPressureReadings")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .collect();
    for (const reading of bloodPressureReadings) {
      await ctx.db.delete(reading._id);
    }

    const movementData = await ctx.db
      .query("movementData")
      .withIndex("byUserIdAndDate", (q) => q.eq("userId", userId))
      .collect();
    for (const day of movementData) {
      await ctx.db.delete(day._id);
    }

    const sessions = await ctx.db
      .query("authSessions")
      .filter((q) => q.eq(q.field("userId"), userId))
      .collect();
    for (const session of sessions) {
      await ctx.db.delete(session._id);
    }

    const accounts = await ctx.db
      .query("authAccounts")
      .filter((q) => q.eq(q.field("userId"), userId))
      .collect();
    for (const account of accounts) {
      await ctx.db.delete(account._id);
    }

    const observedLinks = await ctx.db
      .query("observerLinks")
      .withIndex("byObserverId", (q) => q.eq("observerId", userId))
      .collect();
    const observingLinks = await ctx.db
      .query("observerLinks")
      .withIndex("byPatientId", (q) => q.eq("patientId", userId))
      .collect();

    // Фаза 81, WR-05 (D-08): ожидающие подключения хранят полный номер
    // третьего лица; чистим их вместе с аккаунтом. Номер не логируем.
    const deletedConnectionIds = new Set<Id<"phoneConnections">>();
    const deleteConnectionOnce = async (row: Doc<"phoneConnections">) => {
      if (deletedConnectionIds.has(row._id)) return;
      deletedConnectionIds.add(row._id);
      await ctx.db.delete(row._id);
    };
    // (а) пользователь как врач: все его строки.
    const doctorConnections = await ctx.db
      .query("phoneConnections")
      .withIndex("byDoctorUserId", (q) => q.eq("doctorUserId", userId))
      .collect();
    for (const row of doctorConnections) {
      await deleteConnectionOnce(row);
    }
    // (б) строки, привязанные к связям пользователя (пациент и наблюдатель).
    for (const link of [...observingLinks, ...observedLinks]) {
      const linked = await ctx.db
        .query("phoneConnections")
        .withIndex("byLinkId", (q) => q.eq("linkId", link._id))
        .collect();
      for (const row of linked) {
        await deleteConnectionOnce(row);
      }
    }
    // (в) строки других врачей на подтверждённый номер владельца.
    if (user?.phone !== undefined && user.phoneVerificationTime !== undefined) {
      const ownPhone = user.phone;
      const byPhone = await ctx.db
        .query("phoneConnections")
        .withIndex("byPhone", (q) => q.eq("phone", ownPhone))
        .collect();
      for (const row of byPhone) {
        await deleteConnectionOnce(row);
      }
    }

    for (const link of observedLinks) {
      await ctx.db.delete(link._id);
    }
    for (const link of observingLinks) {
      await ctx.db.delete(link._id);
    }

    const pushTokens = await ctx.db
      .query("pushTokens")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .collect();
    for (const token of pushTokens) {
      await ctx.db.delete(token._id);
    }

    const doctorRows = await ctx.db
      .query("doctors")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .collect();
    for (const doctor of doctorRows) {
      await ctx.db.delete(doctor._id);
    }

    // Фаза 80: 2FA-секрет, 2FA-сессии и роль платформенного админа.
    // auditEvents НЕ удаляем: журнал безопасности хранит только id и типы
    // событий, без персональных данных, и нужен для расследований.
    const doctorTotpRows = await ctx.db
      .query("doctorTotp")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .collect();
    for (const row of doctorTotpRows) {
      await ctx.db.delete(row._id);
    }
    const doctorSessionRows = await ctx.db
      .query("doctorSessions")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .collect();
    for (const row of doctorSessionRows) {
      await ctx.db.delete(row._id);
    }
    const platformAdminRows = await ctx.db
      .query("platformAdmins")
      .withIndex("byUserId", (q) => q.eq("userId", userId))
      .collect();
    for (const row of platformAdminRows) {
      await ctx.db.delete(row._id);
    }

    // D-09: журнал доступа удаляется вместе с аккаунтом и пациента, и
    // наблюдателя; отложенные recalcDay для удалённого пользователя сами
    // подчищают свои строки (план 03). accessLogs чистятся по индексам
    // byObserverId и byPatientIdAndAccessedAt, плюс weightEntries,
    // dailyAggregates, aggregateRecalcQueue. Остаток сверх лимита транзакции
    // (Pitfall 6) дочищает purgeUserRows.
    const purgeTargets: PurgeTarget[] = [
      "accessLogsAsObserver",
      "accessLogsAsPatient",
      // Заметки врачей о пациенте уходят с его аккаунтом. Заметки, где
      // удаляемый пользователь автор, остаются (история пациента в клинике;
      // автор показывается как бывший сотрудник). Решение по умолчанию, A7.
      "doctorNotesAsPatient",
      "weightEntries",
      "dailyAggregates",
      "aggregateRecalcQueue",
    ];
    for (const target of purgeTargets) {
      const deleted = await purgeBatch(ctx, userId, target);
      if (deleted === PURGE_BATCH) {
        await ctx.scheduler.runAfter(0, internal.users.purgeUserRows.default, {
          userId,
          target,
        });
      }
    }

    await ctx.db.delete(userId);
  },
});

export default deleteUser;
