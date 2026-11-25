import { v } from "convex/values";
import { internal } from "../../_generated/api";
import { internalAction } from "../../_generated/server";
import logError from "../../../lib/utils/logError";
import { maskPhone } from "../../utils/otpErrors";
import { sendTwilioWhatsAppCode } from "../../utils/twilioWhatsApp";

// Отправка кода подключения в WhatsApp. Код живёт только в памяти действия.
export default internalAction({
  args: { connectionId: v.id("phoneConnections") },
  handler: async (ctx, args) => {
    const issued = await ctx.runMutation(
      internal.doctor.connect.issueCode.default,
      { connectionId: args.connectionId },
    );
    if (issued === null) return null;
    try {
      const result = await sendTwilioWhatsAppCode(issued.phone, issued.code);
      await ctx.runMutation(internal.doctor.connect.applySendResult.default, {
        connectionId: args.connectionId,
        ...(result.ok
          ? { sendState: "sent" as const }
          : { sendState: "failed" as const, sendError: result.code }),
      });
    } catch {
      // Текст исключения не логируем: он может содержать номер.
      logError(
        "connect sendCode failed",
        new Error(`pipeline error ${maskPhone(issued.phone)}`),
      );
      await ctx.runMutation(internal.doctor.connect.applySendResult.default, {
        connectionId: args.connectionId,
        sendState: "failed",
        sendError: "UNKNOWN",
      });
    }
    return null;
  },
});
