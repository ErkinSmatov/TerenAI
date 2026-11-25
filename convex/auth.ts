import { convexAuth } from "@convex-dev/auth/server";
import Google from "@auth/core/providers/google";
import Apple, { AppleProfile } from "@auth/core/providers/apple";
import { Anonymous } from "@convex-dev/auth/providers/Anonymous";
import { ConvexCredentials } from "@convex-dev/auth/providers/ConvexCredentials";
import { Password } from "@convex-dev/auth/providers/Password";
import { ConvexError } from "convex/values";
import { z } from "zod";
import { ResendOTP } from "./ResendOTP";
import { ResendDoctorReset, ResendDoctorVerify } from "./ResendDoctorEmail";
import {
  DOCTOR_PASSWORD_PROVIDER_ID,
  createOrUpdateUserWithDoctorIsolation,
  isDoctorProvider,
} from "./utils/authUserLinking";
import { scheduleConnectClaim } from "./connect/utils/claimHook";
import { WhatsAppOTP } from "./WhatsAppOTP";
import { TelegramOTP } from "./TelegramOTP";
import { MutationCtx } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { profilesConfig } from "../config/profilesConfig";
import testingConfig from "../config/testingConfig";

type AppleProfileWithUser = AppleProfile & {
  user?: {
    name: {
      firstName: string;
      lastName: string;
    };
  };
};

const emailSchema = z.email().max(254);

function normalizeEmail(raw: unknown): string {
  return emailSchema.parse(
    typeof raw === "string" ? raw.trim().toLowerCase() : "",
  );
}

// Первый фактор врача (80-05). Password.js вызывает profile() синхронно без
// await, поэтому лимиты (async runMutation) вешаются на authorize обёрткой.
const doctorPasswordBase = Password({
  id: DOCTOR_PASSWORD_PROVIDER_ID,
  verify: ResendDoctorVerify,
  reset: ResendDoctorReset,
  profile(params) {
    const email = normalizeEmail(params.email);
    return { email };
  },
  validatePasswordRequirements(password: string) {
    if (!password || password.length < 12 || password.length > 128) {
      throw new ConvexError("WEAK_PASSWORD");
    }
  },
});

export const doctorPassword: typeof doctorPasswordBase = {
  ...doctorPasswordBase,
  authorize: async (params, ctx) => {
    const flow = params.flow;
    if (flow === "signUp" || flow === "reset") {
      const email = normalizeEmail(params.email);
      const { ok } = await ctx.runMutation(
        internal.doctor.checkAuthLimit.default,
        { email, kind: flow },
      );
      if (!ok) throw new ConvexError("RATE_LIMITED");
    }
    return await doctorPasswordBase.authorize(params, ctx);
  },
};

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [
    Google,
    Apple({
      profile: (appleInfo: AppleProfileWithUser) => {
        const name = appleInfo.user
          ? `${appleInfo.user.name.firstName} ${appleInfo.user.name.lastName}`
          : undefined;
        return {
          id: appleInfo.sub,
          name: name,
          email: appleInfo.email,
        };
      },
    }),
    ResendOTP,
    doctorPassword,
    WhatsAppOTP,
    TelegramOTP,
    // Гостевой вход: создаёт настоящего пользователя без email/провайдера,
    // поэтому все auth-гейтнутые функции и <Stack.Protected> работают без правок.
    Anonymous,
    ConvexCredentials({
      id: "password",
      authorize: async (credentials, ctx) => {
        const email = credentials.email as string;
        const password = credentials.password as string;

        if (
          email === testingConfig.testEmail &&
          password === testingConfig.testPassword
        ) {
          const userId = await ctx.runMutation(
            api.testing.getOrCreateTestUser.default,
            { email, password },
          );
          return { userId };
        }
        return null;
      },
    }),
    // Вход для ревьюера App Store по тестовому номеру: без отправки и проверки
    // кода. Принимает только testingConfig.reviewerPhone.
    ConvexCredentials({
      id: "phone-review",
      authorize: async (credentials, ctx) => {
        if (credentials.phone !== testingConfig.reviewerPhone) return null;
        const userId = await ctx.runMutation(
          internal.testing.getOrCreateReviewerPhoneUser.default,
          { phone: testingConfig.reviewerPhone },
        );
        return { userId };
      },
    }),
  ],
  callbacks: {
    // Если задан createOrUpdateUser, библиотека НЕ вызывает
    // afterUserCreatedOrUpdated (users.js 0.0.90), поэтому создание profiles
    // пациента перенесено сюда. Врачу пациентский profiles не создаётся.
    async createOrUpdateUser(ctx, args) {
      const mctx = ctx as MutationCtx;
      const userId = await createOrUpdateUserWithDoctorIsolation(mctx, args);
      if (isDoctorProvider(args.provider.id)) return userId;

      const profile = await mctx.db
        .query("profiles")
        .filter((q) => q.eq(q.field("userId"), userId))
        .first();

      if (profile === null) {
        await mctx.db.insert("profiles", {
          userId,
          ...profilesConfig.defaultValues,
        });
      }

      await scheduleConnectClaim(mctx, args, userId);
      return userId;
    },
  },
});
