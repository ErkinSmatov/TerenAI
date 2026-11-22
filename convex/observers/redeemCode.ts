import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation, type MutationCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import { Id } from "../_generated/dataModel";
import { v } from "convex/values";
import logError from "@/lib/utils/logError";
import { rateLimiter } from "../rateLimit";
import {
  REDEEM_ERRORS,
  isPendingExpired,
  normalizeLinkStatus,
  pickEffectiveLink,
  resolveTransition,
  shouldNotifyRequest,
  type LinkStatus,
  type RedeemErrorCode,
} from "@/lib/observers/linkStatus";
import { PUSH_CATALOG } from "@/lib/notifications/pushCatalog";
import { isQuietHours } from "@/lib/notifications/pushRules";
import { pickLatestTokenRows } from "@/lib/notifications/tokenDedupe";
import { loadPairLinks } from "./utils/pairLinks";

const CODE_FORMAT = /^\d{5}$/;

type RedeemResult =
  | { ok: true; linkId: Id<"observerLinks">; status: LinkStatus }
  | { ok: false; error: RedeemErrorCode };

// Старые клиенты (1.2.1(24)) ждут контракт до фазы 78: возвращается Id связи,
// ошибки бросаются как Error. Новый клиент передаёт supportsPending: true и
// получает RedeemResult. До списания лимитов (проверка формата) legacy-ветка
// бросает Error. ПОСЛЕ списания бросать нельзя: исключение откатывает записи
// rate-limiter, и подбор кода без supportsPending ничего бы не стоил (T-78-19).
// Там legacy-клиент получает null без исключения (его UI покажет «успех»).
const LEGACY_MESSAGES: Record<RedeemErrorCode, string> = {
  [REDEEM_ERRORS.notFound]: "Code not found",
  [REDEEM_ERRORS.self]: "Cannot observe yourself",
  [REDEEM_ERRORS.notAccepted]: "Code not found",
};

function failure(error: RedeemErrorCode, supportsPending: boolean): RedeemResult {
  if (!supportsPending) throw new Error(LEGACY_MESSAGES[error]);
  return { ok: false, error };
}

// Ошибка после списания лимитов: не бросаем, чтобы счётчики лимитеров остались.
function failureCharged(
  error: RedeemErrorCode,
  supportsPending: boolean
): RedeemResult {
  if (!supportsPending) return null as unknown as RedeemResult;
  return { ok: false, error };
}

function success(
  linkId: Id<"observerLinks">,
  status: LinkStatus,
  supportsPending: boolean
): RedeemResult {
  // Legacy-клиент получает голый Id, как до фазы 78 (тип подменяется намеренно).
  if (!supportsPending) return linkId as unknown as RedeemResult;
  return { ok: true, linkId, status };
}

// Потолок pending-запросов к одному пациенту (WR-07): не даёт множеству
// аккаунтов засыпать одного пациента запросами и пушами.
const MAX_PENDING_PER_PATIENT = 20;

async function notifyPatient(
  ctx: MutationCtx,
  patientId: Id<"users">,
  linkId: Id<"observerLinks">,
  lastNotifiedAt: number | undefined,
  now: number
): Promise<void> {
  if (!shouldNotifyRequest(lastNotifiedAt, now)) return;
  const tokenRows = await ctx.db
    .query("pushTokens")
    .withIndex("byUserId", (q) => q.eq("userId", patientId))
    .collect();
  const entry = PUSH_CATALOG["OBS-01"];
  const messages = pickLatestTokenRows(tokenRows)
    .keep.filter((token) => !isQuietHours(now, token.timezoneOffsetMinutes))
    .map((token) => ({
      expoPushToken: token.expoPushToken,
      title: entry.title,
      body: entry.texts[0],
      data: { url: entry.url },
    }));
  if (messages.length === 0) return;
  await ctx.scheduler.runAfter(
    0,
    internal.notifications.sendPushNotification.default,
    { messages }
  );
  await ctx.db.patch(linkId, { lastNotifiedAt: now });
}

const redeemCode = mutation({
  args: {
    code: v.string(),
    supportsPending: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<RedeemResult> => {
    const { code } = args;
    const supportsPending = args.supportsPending === true;
    try {
      const observerId = await getAuthUserId(ctx);
      if (observerId === null) throw new Error("Unauthorized");

      // Валидация формы кода до любого обращения к базе и до лимитов —
      // ничего не списывается, ответ неотличим от «нет такого кода».
      if (!CODE_FORMAT.test(code)) {
        return failure(REDEEM_ERRORS.notFound, supportsPending);
      }

      // Три независимых лимита, все до поиска профиля:
      // - по observerId — ограничивает одного вызывающего;
      // - по паре (observerId, code) — повторы одного аккаунта против одного кода;
      // - глобальный без key — потолок подбора 5-значного кода (100 000
      //   значений) суммарно по всем аккаунтам; per-account лимит
      //   обходится созданием новых аккаунтов.
      await rateLimiter.limit(ctx, "observerCodeGlobal", { throws: true });
      await rateLimiter.limit(ctx, "observerCodeRedeem", {
        key: observerId,
        throws: true,
      });
      await rateLimiter.limit(ctx, "observerCodeGuess", {
        key: `${observerId}:${code}`,
        throws: true,
      });

      const patientProfile = await ctx.db
        .query("profiles")
        .withIndex("byObserverCode", (q) => q.eq("observerCode", code))
        .first();
      // После списания лимитов не бросать: исключение откатывает записи
      // rate-limiter вместе с мутацией, и перебор кода перестаёт ограничиваться.
      if (!patientProfile) {
        return failureCharged(REDEEM_ERRORS.notFound, supportsPending);
      }

      const patientId = patientProfile.userId;
      // См. комментарий выше: возвращаем результат, а не бросаем.
      if (patientId === observerId) {
        return failureCharged(REDEEM_ERRORS.self, supportsPending);
      }

      const now = Date.now();
      const pairLinks = await loadPairLinks(ctx, observerId, patientId);
      const effective = pickEffectiveLink(pairLinks);
      let current = effective ? normalizeLinkStatus(effective.status) : null;
      // D-08: pending старше 14 дней до срабатывания cron считается expired,
      // иначе наблюдатель получил бы noop на мёртвый запрос.
      if (
        effective &&
        current === "pending" &&
        isPendingExpired(effective.requestedAt ?? effective._creationTime, now)
      ) {
        current = "expired";
      }
      const result = resolveTransition({
        current,
        action: "request",
        actor: "observer",
        now,
        respondedAt: effective?.respondedAt,
      });

      // D-10: текст нейтральный, слово declined в ответе не используется.
      if (result.kind === "cooldown") {
        return failureCharged(REDEEM_ERRORS.notAccepted, supportsPending);
      }
      if (result.kind === "forbidden") {
        return failureCharged(REDEEM_ERRORS.notFound, supportsPending);
      }
      // Идемпотентно (pending или active): повторный push только по WR-07 ниже.
      if (result.kind === "noop") {
        if (!effective || current === null) {
          return failureCharged(REDEEM_ERRORS.notFound, supportsPending);
        }
        // WR-07: если push не ушёл (тихие часы, lastNotifiedAt не выставлен),
        // повторный ввод кода даёт ещё одну попытку отправки.
        if (current === "pending" && effective.lastNotifiedAt === undefined) {
          await notifyPatient(ctx, patientId, effective._id, undefined, now);
        }
        return success(effective._id, current, supportsPending);
      }

      // Потолок pending на пациента: новый запрос сверх лимита отклоняется
      // нейтральной ошибкой (без броска: лимиты уже списаны).
      const patientLinks = await ctx.db
        .query("observerLinks")
        .withIndex("byPatientId", (q) => q.eq("patientId", patientId))
        .collect();
      const pendingCount = patientLinks.filter(
        (link) =>
          normalizeLinkStatus(link.status) === "pending" &&
          !isPendingExpired(link.requestedAt ?? link._creationTime, now)
      ).length;
      if (pendingCount >= MAX_PENDING_PER_PATIENT) {
        return failureCharged(REDEEM_ERRORS.notAccepted, supportsPending);
      }

      let linkId: Id<"observerLinks">;
      if (!effective) {
        linkId = await ctx.db.insert("observerLinks", {
          observerId,
          patientId,
          status: "pending",
          requestedAt: now,
        });
      } else {
        // Повторный запрос после revoked разрешён сразу (допущение A4).
        // Только эффективная строка: остальные строки пары (дубликаты) не
        // трогаем, чтобы не стереть respondedAt/endedBy.
        await ctx.db.patch(effective._id, {
          status: "pending",
          requestedAt: now,
          respondedAt: undefined,
          confirmedAt: undefined,
          endedBy: undefined,
        });
        linkId = effective._id;
      }

      // D-01, D-02: push не чаще раза в 24 часа на пару и не в тихие часы
      // (допущение A3: бейдж и модалка всё равно сработают).
      await notifyPatient(ctx, patientId, linkId, effective?.lastNotifiedAt, now);

      return success(linkId, "pending", supportsPending);
    } catch (error) {
      logError("redeemCode error", error);
      throw error;
    }
  },
});

export default redeemCode;
