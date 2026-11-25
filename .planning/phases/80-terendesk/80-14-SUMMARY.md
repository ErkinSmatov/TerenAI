---
phase: 80-terendesk
plan: 14
subsystem: verification
tags: [contract-check, e2e, hosting-decision]
requires: [80-08, 80-10, 80-11, 80-12, 80-13]
provides:
  - scripts/checks/doctorApiContract.check.mjs (npm run check:doctorApi): манифест TerenDesk совпадает с 17 функциями CalYo
  - Решения D-18 (хостинг, домен, отправитель)
  - Сквозная проверка на dev (частично, см. ниже)
affects: [80-15]
requirements-completed: [DAUTH-01, DAUTH-02, DAUTH-03, DAUTH-04]
completed: 2026-11-26
---

# Phase 80 Plan 14: контракт, решения, e2e на dev Summary

## Решения D-18 (пользователь)
- Хостинг TerenDesk: Vercel (Plesk-хостинг ps.kz общий, под Next.js SSR не подходит).
- Сайт: `desk.terenai.kz` (CNAME на Vercel); вместо `terenai-desk.kz` из плана 80-15.
- Отправитель: `TerenDesk <info@terenai.kz>`; домен terenai.kz верифицирован в Resend (DNS-зона ведётся в кабинете ps.kz, не в Plesk).
- Окружения: пока только dev Convex, prod нет.
- На dev выставлены: TOTP_ENC_KEY, AUTH_RESEND_KEY, DOCTOR_EMAIL_FROM, DOCTOR_SITE_URL=http://localhost:3000 (на desk.terenai.kz переключить при деплое).

## Задача 1: контрактная проверка (коммит 1929d15)
17 функций манифеста совпадают с публичными функциями convex/doctor/** и convex/admin/**; оба репозитория зелёные.

## Задача 3: e2e на dev (пользователь: approved)
Пройдено: регистрация с кодом на email (письмо с info@terenai.kz), данные врача, TOTP, верификация админом с клиникой и ролью, вход врача, защита /admin.
Найдено и исправлено: ошибка меню аккаунта (onSelect из серверного компонента), gap-план 80-16.

### Не проверено, передано тестеру (решение пользователя)
- Шаг 4: блокировка после 5 неверных TOTP (`totp_failed`, `totp_locked`).
- Шаг 8: «Сбросить 2FA» и «Отклонить» (`totp_reset`, `doctor_rejected`).
- Шаг 10: регрессия входа пациента в мобильном приложении на dev.

### Аудит dev (auditEvents, 14 записей)
События: password_sign_in 3, registration_completed 2, totp_enrolled 2, totp_verified 1, platform_admin_created, clinic_created, clinic_linked, role_changed, doctor_verified, sign_out по 1. Нет email, паролей, ФИО, телефонов, кодов. `meta.code` у password_sign_in это id документа Convex, не код.
События totp_failed, totp_locked, totp_reset, doctor_rejected в выгрузке отсутствуют, потому что шаги 4 и 8 не выполнялись; код их пишет (totpAttempt.ts, resetTotp.ts, rejectDoctor.ts).

## Открытое
- Шаги 4, 8, 10 и повторная выгрузка аудита после них.
- npm audit по зависимостям TerenDesk (53 уязвимости в дереве) не рассматривался.
