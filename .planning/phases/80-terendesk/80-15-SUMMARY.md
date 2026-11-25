---
phase: 80-terendesk
plan: 15
subsystem: deploy
tags: [github, deferred-prod]
status: partial
requires: [80-14]
completed: 2026-11-26
---

# Phase 80 Plan 15: прод-запуск Summary (частично, prod отложен)

## Выполнено
- Задача 1 (решение пользователя): только push в GitHub.
- Задача 2 (push): `git remote add origin https://github.com/ErkinSmatov/TerenAI-Desk.git`, `git push -u origin main`; ветка main отслеживает origin/main. Перед push проверено: в истории TerenDesk (17 коммитов) только `.env.example` без значений, секретов нет.

## Отложено (prod Convex отсутствует, решение пользователя D-18)
- Прод-деплой бэкенда (`npx convex deploy`), prod-переменные (свой TOTP_ENC_KEY, DOCTOR_EMAIL_FROM, DOCTOR_SITE_URL=https://desk.terenai.kz), прод-админ.
- Подключение Vercel к репозиторию, домен desk.terenai.kz (CNAME), env NEXT_PUBLIC_CONVEX_URL, проверка заголовков HSTS/CSP/X-Frame-Options на https://desk.terenai.kz/sign-in.
- Критерий 1 роадмапа «деплоится» закрыт только локальной сборкой (`npm run build`), реальный деплой не выполнялся.

## Отличие от плана
Домен `desk.terenai.kz` вместо `terenai-desk.kz`; отправитель `info@terenai.kz` (домен верифицирован в Resend).
