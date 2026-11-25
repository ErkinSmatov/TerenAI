---
phase: 80-terendesk
plan: 17
status: complete
gap_closure: true
---

# 80-17 SUMMARY: gap-план по code review фазы 80

## Закрыто

Бэкенд (CalYo):
- CR-01: `resetTotp` удаляет `authSessions` врача и их `authRefreshTokens`, сбрасывает лимитер `doctorTotpFail`. Открытая сессия после сброса не проходит гейт `authed`, перенастроить 2FA нельзя. Тест падал без правки.
- WR-03: повторные `verifyDoctor` (статус уже verified) и `rejectDoctor` (уже rejected) возвращают `{ ok: true, code: "no_change" }` без записи, письма и аудита. Тест падал без правки.
- WR-04: убраны дефолты `DOCTOR_SITE_URL` и `DOCTOR_EMAIL_FROM`; при отсутствии переменной письмо не уходит, бросается понятная ошибка. В `ResendDoctorEmail.ts` адрес читается при отправке, а не при загрузке модуля, чтобы не ломать весь auth.
- WR-02: `listDoctors` (лимит 200) и `listClinics` (500) берут свежие строки (`order("desc")`), возвращают `truncated`.
- WR-06: по `@convex-dev/auth` 0.0.90 базовый `Password.authorize` берёт email из `profile()` для всех flow (signUp, signIn, reset, reset-verification, email-verification), поэтому проблема не воспроизводится. Код не менялся, добавлен тест `convex/doctor/authEmail.test.ts` (signIn и reset). Для него `doctorPassword` в `convex/auth.ts` экспортируется.

Фронтенд (TerenDesk):
- WR-01: `clearCredentials()` после `router.replace`, ветка «данные не сохранились» не показывается, пока `pending`.
- WR-05: `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx` на русском. Перехват исключений в `callQuery`/`callMutation` не делался (риск для существующих вызовов), ограничились границами ошибок.
- WR-06: проверка формата `doctorId` (регэксп) с `notFound()`, явный `switch` вместо приведения типа.
- WR-09: `SignOutButton`: `toast.error` при сбое, `setPending(false)` в `finally`, переход на /sign-in только после успешного `signOut`.
- WR-10: `SignOutButton` пробрасывает `...props` и `ref` на `Button`, `onClick` вызывается вместе с внутренним.
- Сопутствующее для WR-02: типы `truncated` в `lib/convexApi.ts` и подсказка «Показаны не все записи» на страницах заявок, врачей и клиник.

## Перенесено в бэклог
- Бэкенд: WR-01 (шум аудита от анонимных вызовов), WR-05 (лимиты по email), WR-07 (recordSessionStart), все Info.
- Фронтенд: WR-02, WR-03, WR-04, WR-07, WR-08 (проверить на production-сборке), WR-11, все Info.

## Проверки
CalYo: vitest 75 тестов зелёные, `tsc --noEmit` чисто, `check:doctorGate`, `check:doctorApi` OK, `scripts/checks/doctorData.check.mjs` OK.
TerenDesk: `tsc --noEmit`, `eslint .`, `npm test` (42 теста), `npm run build` зелёные.

## Отклонения
- Скрипта `npm run check:doctorData` в package.json нет, запускал напрямую `node scripts/checks/doctorData.check.mjs`.
- `lib/convexApi.manifest.json` не менялся: манифест содержит только имена функций. Типы возвращаемых значений обновлены в `lib/convexApi.ts`.
- Существующий тест resetTotp потерял проверку `needs_totp_setup` по старой сессии (по CR-01 сессия теперь отозвана); её заменяет новый тест CR-01.

## Коммиты
- CalYo: 67c6450 (CR-01, WR-03), 34fc6c4 (WR-04, WR-02, WR-06)
- TerenDesk: bc9d1ee (фронтенд)
