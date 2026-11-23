import { v } from "convex/values";
import { Resend as ResendAPI } from "resend";
import { internalAction } from "../_generated/server";

// Письмо врачу о решении по заявке. Ссылка берётся из DOCTOR_SITE_URL (D-18),
// переменную SITE_URL Convex Auth не трогаем: ею пользуется приложение.
export default internalAction({
  args: {
    email: v.string(),
    fullName: v.string(),
    decision: v.union(v.literal("verified"), v.literal("rejected")),
  },
  handler: async (_ctx, args) => {
    const from = process.env.DOCTOR_EMAIL_FROM ?? "TerenDesk <sign-in@terenaiapp.com>";
    const url = process.env.DOCTOR_SITE_URL ?? "https://terenai-desk.kz";
    const verified = args.decision === "verified";
    const subject = verified
      ? "Заявка в TerenDesk подтверждена"
      : "Заявка в TerenDesk отклонена";
    const text = verified
      ? `Здравствуйте, ${args.fullName}! Ваша заявка подтверждена. Войдите в кабинет: ${url}`
      : `Здравствуйте, ${args.fullName}! Мы не смогли подтвердить ваши данные. Напишите в поддержку Teren, и мы поможем разобраться.`;
    const resend = new ResendAPI(process.env.AUTH_RESEND_KEY);
    const { error } = await resend.emails.send({ from, to: [args.email], subject, text });
    if (error) throw new Error(JSON.stringify(error));
  },
});
