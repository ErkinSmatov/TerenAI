import { describe, expect, test } from "vitest";
import { makeTest } from "../test.setup";
import { asSession, seedDoctorAccount, seedPatientLink } from "../test.fixtures";
import { accessPatient, resolveGate, runGatedMutation } from "./gateway";

const codeOf = (r: { ok: boolean; code?: string }) => (r.ok ? "ok" : r.code);

describe("gateway account", () => {
  test("пациент приложения без doctor-password: not_doctor_account на всех уровнях", async () => {
    const t = makeTest();
    const s = await seedDoctorAccount(t, {
      email: "p@x.kz",
      doctorAccount: false,
      doctorStatus: null,
      twoFactor: "valid",
    });
    const res = await asSession(t, s.userId, s.sessionId).run(async (ctx) => [
      await resolveGate(ctx, "authed"),
      await resolveGate(ctx, "doctor"),
      await resolveGate(ctx, "verifiedDoctor"),
      await resolveGate(ctx, "admin"),
    ]);
    expect(res.map(codeOf)).toEqual([
      "not_doctor_account",
      "not_doctor_account",
      "not_doctor_account",
      "not_doctor_account",
    ]);
  });
});

describe("gateway 2fa", () => {
  test("без doctorSessions: 2fa_required, authed проходит", async () => {
    const t = makeTest();
    const s = await seedDoctorAccount(t, { email: "a@x.kz", doctorStatus: "pending" });
    const [authed, doctor] = await asSession(t, s.userId, s.sessionId).run(
      async (ctx) => [await resolveGate(ctx, "authed"), await resolveGate(ctx, "doctor")]
    );
    expect(authed.ok).toBe(true);
    expect(codeOf(doctor)).toBe("2fa_required");
  });

  test("expiresAt в прошлом: session_expired", async () => {
    const t = makeTest();
    const s = await seedDoctorAccount(t, {
      email: "a@x.kz",
      twoFactor: "expired",
      withClinic: true,
    });
    const r = await asSession(t, s.userId, s.sessionId).run((ctx) =>
      resolveGate(ctx, "doctor")
    );
    expect(codeOf(r)).toBe("session_expired");
  });

  test("валидный 2FA: doctor ok", async () => {
    const t = makeTest();
    const s = await seedDoctorAccount(t, { email: "a@x.kz", twoFactor: "valid" });
    const r = await asSession(t, s.userId, s.sessionId).run((ctx) =>
      resolveGate(ctx, "doctor")
    );
    expect(r.ok).toBe(true);
  });
});

describe("gateway status", () => {
  test("pending и rejected: not_verified", async () => {
    const t = makeTest();
    for (const status of ["pending", "rejected"] as const) {
      const s = await seedDoctorAccount(t, {
        email: `${status}@x.kz`,
        doctorStatus: status,
        twoFactor: "valid",
        withClinic: true,
      });
      const r = await asSession(t, s.userId, s.sessionId).run((ctx) =>
        resolveGate(ctx, "verifiedDoctor")
      );
      expect(codeOf(r)).toBe("not_verified");
    }
  });

  test("verified без клиники: no_clinic", async () => {
    const t = makeTest();
    const s = await seedDoctorAccount(t, { email: "a@x.kz", twoFactor: "valid" });
    const r = await asSession(t, s.userId, s.sessionId).run((ctx) =>
      resolveGate(ctx, "verifiedDoctor")
    );
    expect(codeOf(r)).toBe("no_clinic");
  });

  test("роль не из списка: forbidden_role; с клиникой и ролью ok", async () => {
    const t = makeTest();
    const s = await seedDoctorAccount(t, {
      email: "a@x.kz",
      twoFactor: "valid",
      withClinic: true,
      clinicRole: "doctor",
    });
    const [bad, good] = await asSession(t, s.userId, s.sessionId).run(
      async (ctx) => [
        await resolveGate(ctx, "verifiedDoctor", { roles: ["owner"] }),
        await resolveGate(ctx, "verifiedDoctor"),
      ]
    );
    expect(codeOf(bad)).toBe("forbidden_role");
    expect(good.ok).toBe(true);
  });

  test("нет профиля doctors: no_doctor_profile", async () => {
    const t = makeTest();
    const s = await seedDoctorAccount(t, {
      email: "a@x.kz",
      doctorStatus: null,
      twoFactor: "valid",
    });
    const r = await asSession(t, s.userId, s.sessionId).run((ctx) =>
      resolveGate(ctx, "doctor")
    );
    expect(codeOf(r)).toBe("no_doctor_profile");
  });
});

describe("gateway admin", () => {
  test("не админ: not_admin; админ без 2FA: 2fa_required; с 2FA: ok", async () => {
    const t = makeTest();
    const plain = await seedDoctorAccount(t, { email: "d@x.kz", twoFactor: "valid" });
    const noTf = await seedDoctorAccount(t, {
      email: "n@x.kz",
      platformAdmin: true,
      doctorStatus: null,
    });
    const adm = await seedDoctorAccount(t, {
      email: "ad@x.kz",
      platformAdmin: true,
      doctorStatus: null,
      twoFactor: "valid",
    });
    const r1 = await asSession(t, plain.userId, plain.sessionId).run((ctx) =>
      resolveGate(ctx, "admin")
    );
    const r2 = await asSession(t, noTf.userId, noTf.sessionId).run((ctx) =>
      resolveGate(ctx, "admin")
    );
    const r3 = await asSession(t, adm.userId, adm.sessionId).run((ctx) =>
      resolveGate(ctx, "admin")
    );
    expect(codeOf(r1)).toBe("not_admin");
    expect(codeOf(r2)).toBe("2fa_required");
    expect(codeOf(r3)).toBe("ok");
  });
});

describe("gateway audit", () => {
  test("отказ пишет access_denied, handler не вызывается", async () => {
    const t = makeTest();
    const s = await seedDoctorAccount(t, { email: "a@x.kz" });
    let called = false;
    const r = await asSession(t, s.userId, s.sessionId).run((ctx) =>
      runGatedMutation(ctx, "doctor", "doctor/test:fn", () => {
        called = true;
        return Promise.resolve(1);
      })
    );
    expect(r).toEqual({ ok: false, code: "2fa_required" });
    expect(called).toBe(false);
    const rows = await t.run((ctx) => ctx.db.query("auditEvents").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].event).toBe("access_denied");
    expect(rows[0].actorUserId).toBe(s.userId);
    expect(rows[0].meta).toEqual({ code: "2fa_required", fn: "doctor/test:fn" });
  });

  test("успех вызывает handler и не пишет аудит", async () => {
    const t = makeTest();
    const s = await seedDoctorAccount(t, { email: "a@x.kz", twoFactor: "valid" });
    const r = await asSession(t, s.userId, s.sessionId).run((ctx) =>
      runGatedMutation(ctx, "doctor", "doctor/test:fn", (g) => Promise.resolve(g.userId))
    );
    expect(r).toBe(s.userId);
    const rows = await t.run((ctx) => ctx.db.query("auditEvents").collect());
    expect(rows).toHaveLength(0);
  });
});

describe("gateway link", () => {
  test("pending/revoked: no_active_link и accessLogs denied web", async () => {
    const t = makeTest();
    const s = await seedDoctorAccount(t, {
      email: "a@x.kz",
      twoFactor: "valid",
      withClinic: true,
    });
    for (const status of ["pending", "revoked"] as const) {
      const { patientId } = await seedPatientLink(t, s.userId, status);
      const r = await asSession(t, s.userId, s.sessionId).run(async (ctx) => {
        const g = await resolveGate(ctx, "verifiedDoctor");
        if (!g.ok) throw new Error("gate");
        return accessPatient(ctx, g.gate, patientId, "meals");
      });
      expect(r).toEqual({ ok: false, code: "no_active_link" });
      const logs = await t.run((ctx) =>
        ctx.db
          .query("accessLogs")
          .withIndex("byPatientIdAndAccessedAt", (q) => q.eq("patientId", patientId))
          .collect()
      );
      expect(logs).toHaveLength(1);
      expect(logs[0].outcome).toBe("denied");
      expect(logs[0].channel).toBe("web");
    }
  });

  test("active: ok и accessLogs granted", async () => {
    const t = makeTest();
    const s = await seedDoctorAccount(t, {
      email: "a@x.kz",
      twoFactor: "valid",
      withClinic: true,
    });
    const { patientId } = await seedPatientLink(t, s.userId, "active");
    const r = await asSession(t, s.userId, s.sessionId).run(async (ctx) => {
      const g = await resolveGate(ctx, "verifiedDoctor");
      if (!g.ok) throw new Error("gate");
      return accessPatient(ctx, g.gate, patientId, "glucose");
    });
    expect(r).toEqual({ ok: true });
    const logs = await t.run((ctx) => ctx.db.query("accessLogs").collect());
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      observerId: s.userId,
      patientId,
      section: "glucose",
      outcome: "granted",
      channel: "web",
    });
  });
});

describe("gateway session", () => {
  test("удалённая authSessions: unauthenticated", async () => {
    const t = makeTest();
    const s = await seedDoctorAccount(t, { email: "a@x.kz", twoFactor: "valid" });
    await t.run((ctx) => ctx.db.delete(s.sessionId));
    const r = await asSession(t, s.userId, s.sessionId).run((ctx) =>
      resolveGate(ctx, "authed")
    );
    expect(codeOf(r)).toBe("unauthenticated");
  });

  test("без identity: unauthenticated", async () => {
    const t = makeTest();
    const r = await t.run((ctx) => resolveGate(ctx, "authed"));
    expect(codeOf(r)).toBe("unauthenticated");
  });
});
