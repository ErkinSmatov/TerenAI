import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { anyApi } from "convex/server";
import type { Id } from "../../_generated/dataModel";
import { makeTest } from "../../test.setup";
import { asSession, seedDoctorAccount } from "../../test.fixtures";
import {
  hashConnectCode,
  phoneLimiterKey,
  safeEqual,
} from "../../connect/utils/codeHash";

vi.mock("../../../lib/utils/logError", () => ({ default: vi.fn() }));

const PHONE = "+77011234567";

describe("хеши подключения", () => {
  test("hashConnectCode детерминирован, 64 hex, зависит от connectionId", async () => {
    const a = await hashConnectCode("id1", "123456");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashConnectCode("id1", "123456")).toBe(a);
    expect(await hashConnectCode("id2", "123456")).not.toBe(a);
  });

  test("phoneLimiterKey: хеш от connect:+E.164, без номера", async () => {
    const key = await phoneLimiterKey(PHONE);
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).not.toContain("77011234567");
    expect(await phoneLimiterKey(PHONE)).toBe(key);
    expect(await phoneLimiterKey("+77011234568")).not.toBe(key);
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(`connect:${PHONE}`),
    );
    const expected = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    expect(key).toBe(expected);
  });

  test("safeEqual", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});

describe("sendCode", () => {
  beforeEach(() => {
    vi.stubEnv("TWILIO_ACCOUNT_SID", "ACtest");
    vi.stubEnv("TWILIO_AUTH_TOKEN", "token");
    vi.stubEnv("TWILIO_VERIFY_SERVICE_SID", "VAtest");
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  async function seedRow(
    status: "awaiting_code" | "awaiting_install" = "awaiting_code",
  ) {
    const t = makeTest();
    const doc = await seedDoctorAccount(t, {
      email: "d@x.kz",
      twoFactor: "valid",
    });
    const connectionId = await t.run(async (ctx) => {
      const now = Date.now();
      return await ctx.db.insert("phoneConnections", {
        doctorUserId: doc.userId,
        phone: PHONE,
        phoneMasked: "+7 *** ***-45-67",
        status,
        sendState: "sending",
        attempts: 0,
        createdAt: now,
        expiresAt: now + 24 * 60 * 60 * 1000,
      });
    });
    return { t, connectionId };
  }

  const run = (t: ReturnType<typeof makeTest>, id: Id<"phoneConnections">) =>
    t.action(anyApi.doctor.connect.sendCode.default as never, {
      connectionId: id,
    } as never);

  test("201: sent, хеш задан, открытого кода нет ни в базе, ни в scheduler", async () => {
    const { t, connectionId } = await seedRow();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    await run(t, connectionId);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = fetchMock.mock.calls[0][1] as { body: URLSearchParams };
    expect(init.body.get("To")).toBe(PHONE);
    expect(init.body.get("Channel")).toBe("whatsapp");
    const code = init.body.get("CustomCode") ?? "";
    expect(code).toMatch(/^\d{6}$/);

    const row = await t.run(async (ctx) => await ctx.db.get(connectionId));
    expect(row?.sendState).toBe("sent");
    expect(row?.codeHash).toBe(await hashConnectCode(connectionId, code));
    expect(row?.codeExpiresAt).toBeGreaterThan(Date.now());
    const scheduled = await t.run(
      async (ctx) => await ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(JSON.stringify(row)).not.toContain(code);
    expect(JSON.stringify(scheduled)).not.toContain(code);
  });

  test("400/63015: failed CHANNEL_UNREACHABLE, codeHash сброшен", async () => {
    const { t, connectionId } = await seedRow();
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          new Response(JSON.stringify({ code: 63015, message: "x" }), {
            status: 400,
          }),
        ),
    );
    await run(t, connectionId);
    const row = await t.run(async (ctx) => await ctx.db.get(connectionId));
    expect(row?.sendState).toBe("failed");
    expect(row?.sendError).toBe("CHANNEL_UNREACHABLE");
    expect(row?.codeHash).toBeUndefined();
  });

  describe("поколения отправки (WR-01)", () => {
    const issue = (
      t: ReturnType<typeof makeTest>,
      id: Id<"phoneConnections">,
      generation?: number,
    ) =>
      t.mutation(anyApi.doctor.connect.issueCode.default as never, {
        connectionId: id,
        generation,
      } as never) as Promise<{ phone: string; code: string } | null>;
    const apply = (
      t: ReturnType<typeof makeTest>,
      id: Id<"phoneConnections">,
      args: Record<string, unknown>,
    ) =>
      t.mutation(anyApi.doctor.connect.applySendResult.default as never, {
        connectionId: id,
        ...args,
      } as never);
    const setGeneration = (
      t: ReturnType<typeof makeTest>,
      id: Id<"phoneConnections">,
      sendGeneration: number | undefined,
    ) =>
      t.run(async (ctx) => {
        await ctx.db.patch(id, { sendGeneration });
      });
    const get = (t: ReturnType<typeof makeTest>, id: Id<"phoneConnections">) =>
      t.run(async (ctx) => await ctx.db.get(id));

    test("issueCode прежнего поколения возвращает null и ничего не меняет", async () => {
      const { t, connectionId } = await seedRow();
      await setGeneration(t, connectionId, 2);
      const fresh = await issue(t, connectionId, 2);
      expect(fresh).not.toBeNull();
      const before = await get(t, connectionId);
      expect(await issue(t, connectionId, 1)).toBeNull();
      expect(await get(t, connectionId)).toEqual(before);
    });

    test("applySendResult прежнего поколения не меняет строку; совпадающего работает", async () => {
      const { t, connectionId } = await seedRow();
      await setGeneration(t, connectionId, 2);
      await issue(t, connectionId, 2);
      const before = await get(t, connectionId);
      await apply(t, connectionId, { sendState: "failed", sendError: "UNKNOWN", generation: 1 });
      expect(await get(t, connectionId)).toEqual(before);
      await apply(t, connectionId, { sendState: "sent", generation: 2 });
      expect((await get(t, connectionId))?.sendState).toBe("sent");
      await apply(t, connectionId, { sendState: "failed", sendError: "UNKNOWN", generation: 2 });
      const row = await get(t, connectionId);
      expect(row?.sendState).toBe("failed");
      expect(row?.codeHash).toBeUndefined();
    });

    test("legacy: строка без sendGeneration и вызовы без generation работают", async () => {
      const { t, connectionId } = await seedRow();
      expect(await issue(t, connectionId)).not.toBeNull();
      await apply(t, connectionId, { sendState: "sent" });
      expect((await get(t, connectionId))?.sendState).toBe("sent");
    });

    test("гонка: запоздавший failed первой отправки не стирает код второй", async () => {
      const t = makeTest();
      const doc = await seedDoctorAccount(t, {
        email: "d@x.kz",
        twoFactor: "valid",
        withClinic: true,
      });
      const as = asSession(t, doc.userId, doc.sessionId);
      const start = () =>
        as.mutation(
          anyApi.doctor.connect.startPhone.default as never,
          { country: "KZ", phone: "8 701 123 45 67" } as never,
        ) as unknown as Promise<{ connectionId: Id<"phoneConnections"> }>;
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response("{}", { status: 201 }));
      vi.stubGlobal("fetch", fetchMock);

      const r1 = await start();
      const id = r1.connectionId;
      // Код поколения 1 выдан, ответ Twilio ещё не пришёл.
      expect(await issue(t, id, 1)).not.toBeNull();
      const r2 = await start();
      expect(r2.connectionId).toBe(id);
      expect((await get(t, id))?.sendGeneration).toBe(2);

      await t.finishAllScheduledFunctions(vi.runAllTimers);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const init = fetchMock.mock.calls[0][1] as { body: URLSearchParams };
      const code2 = init.body.get("CustomCode") ?? "";
      let row = await get(t, id);
      expect(row?.sendState).toBe("sent");
      expect(row?.codeHash).toBe(await hashConnectCode(id, code2));

      // Запоздавший 429 первой отправки.
      await apply(t, id, { sendState: "failed", sendError: "RATE_LIMITED", generation: 1 });
      row = await get(t, id);
      expect(row?.sendState).toBe("sent");
      expect(row?.codeHash).toBe(await hashConnectCode(id, code2));
    });
  });

  test("не awaiting_code: fetch не вызывается", async () => {
    const { t, connectionId } = await seedRow("awaiting_install");
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    await run(t, connectionId);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
