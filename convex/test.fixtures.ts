import type { Id } from "./_generated/dataModel";
import { profilesConfig } from "../config/profilesConfig";
import type { makeTest } from "./test.setup";

type T = ReturnType<typeof makeTest>;

export type SeedDoctorOpts = {
  email: string;
  // null = без строки doctors; по умолчанию "verified".
  doctorStatus?: "pending" | "verified" | "rejected" | null;
  clinicRole?: "owner" | "doctor" | "admin";
  withClinic?: boolean;
  twoFactor?: "none" | "valid" | "expired";
  platformAdmin?: boolean;
  // По умолчанию true: authAccounts provider "doctor-password".
  doctorAccount?: boolean;
};

export type SeededDoctor = {
  userId: Id<"users">;
  sessionId: Id<"authSessions">;
  doctorId?: Id<"doctors">;
  clinicId?: Id<"clinics">;
};

const DAY = 24 * 60 * 60 * 1000;

export async function seedDoctorAccount(
  t: T,
  opts: SeedDoctorOpts
): Promise<SeededDoctor> {
  const doctorStatus = opts.doctorStatus === undefined ? "verified" : opts.doctorStatus;
  return await t.run(async (ctx) => {
    const now = Date.now();
    const userId = await ctx.db.insert("users", {});
    const sessionId = await ctx.db.insert("authSessions", {
      userId,
      expirationTime: now + 30 * DAY,
    });
    if (opts.doctorAccount !== false) {
      await ctx.db.insert("authAccounts", {
        userId,
        provider: "doctor-password",
        providerAccountId: opts.email,
      });
    }
    let clinicId: Id<"clinics"> | undefined;
    if (opts.withClinic) {
      clinicId = await ctx.db.insert("clinics", {
        name: "Test Clinic",
        nameNormalized: "test clinic",
        createdAt: now,
        createdBy: userId,
      });
    }
    let doctorId: Id<"doctors"> | undefined;
    if (doctorStatus !== null) {
      doctorId = await ctx.db.insert("doctors", {
        userId,
        fullName: "Test Doctor",
        clinic: "Test Clinic",
        status: doctorStatus,
        origin: "web",
        email: opts.email,
        createdAt: now,
        ...(clinicId ? { clinicId } : {}),
        ...(clinicId ? { clinicRole: opts.clinicRole ?? "doctor" } : {}),
      });
    }
    const tf = opts.twoFactor ?? "none";
    if (tf !== "none") {
      await ctx.db.insert("doctorSessions", {
        sessionId,
        userId,
        verifiedAt: now - 1000,
        expiresAt: tf === "valid" ? now + 12 * 60 * 60 * 1000 : now - 1000,
      });
    }
    if (opts.platformAdmin) {
      await ctx.db.insert("platformAdmins", { userId, createdAt: now });
    }
    return { userId, sessionId, doctorId, clinicId };
  });
}

export async function seedPatientLink(
  t: T,
  observerId: Id<"users">,
  status: "pending" | "active" | "revoked"
): Promise<{ patientId: Id<"users"> }> {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const patientId = await ctx.db.insert("users", {});
    await ctx.db.insert("observerLinks", {
      observerId,
      patientId,
      status,
      requestedAt: now,
      ...(status === "active" ? { confirmedAt: now } : {}),
    });
    return { patientId };
  });
}

// Наблюдатель из приложения: пользователь с сессией, без телефона и профиля.
export async function seedAppUser(
  t: T
): Promise<{ userId: Id<"users">; sessionId: Id<"authSessions"> }> {
  return await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {});
    const sessionId = await ctx.db.insert("authSessions", {
      userId,
      expirationTime: Date.now() + 30 * DAY,
    });
    return { userId, sessionId };
  });
}

export type SeedPhonePatientOpts = {
  verified: boolean;
  provider?: "whatsapp-otp" | "telegram-otp";
  observerCode?: string;
  pushToken?: boolean;
};

// Пациент, вошедший по телефону. verified = true: телефон подтверждён OTP
// (users.phoneVerificationTime и authAccounts.phoneVerified выставлены).
export async function seedPhonePatient(
  t: T,
  phone: string,
  opts: SeedPhonePatientOpts
): Promise<{ userId: Id<"users">; sessionId: Id<"authSessions"> }> {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const userId = await ctx.db.insert("users", {
      phone,
      ...(opts.verified ? { phoneVerificationTime: now } : {}),
    });
    await ctx.db.insert("authAccounts", {
      userId,
      provider: opts.provider ?? "whatsapp-otp",
      providerAccountId: phone,
      ...(opts.verified ? { phoneVerified: phone } : {}),
    });
    await ctx.db.insert("profiles", {
      userId,
      ...profilesConfig.defaultValues,
      ...(opts.observerCode ? { observerCode: opts.observerCode } : {}),
    });
    if (opts.pushToken) {
      await ctx.db.insert("pushTokens", {
        userId,
        expoPushToken: "ExponentPushToken[test]",
        platform: "ios",
        timezoneOffsetMinutes: 0,
        updatedAt: now,
      });
    }
    const sessionId = await ctx.db.insert("authSessions", {
      userId,
      expirationTime: now + 30 * DAY,
    });
    return { userId, sessionId };
  });
}

export function asSession(t: T, userId: Id<"users">, sessionId: Id<"authSessions">) {
  return t.withIdentity({ subject: userId + "|" + sessionId });
}
