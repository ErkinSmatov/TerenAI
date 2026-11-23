# Phase 80: TerenDesk: каркас сайта и вход врача - Research

**Researched:** 2026-11-23
**Domain:** Next.js-сайт + Convex Auth (Password) + самописный TOTP-второй фактор + шлюз доступа и аудит поверх существующего Convex-бэкенда CalYo
**Confidence:** MEDIUM (бэкенд-часть HIGH: прочитан реальный код Convex Auth 0.0.90 в node_modules; интеграция Next 16 + Convex Auth 0.0.90 и межрепозиторные типы MEDIUM/ASSUMED, нужен spike в Wave 0)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Вход и учётка врача**
- **D-01:** Первый фактор — email + пароль (провайдер Password из Convex Auth). Нужен сброс пароля по email (Resend уже подключён в `convex/ResendOTP.ts`; у существующего OTP 4 цифры, для сброса пароля не годится, нужен более стойкий токен).
- **D-02:** Врач — отдельный аккаунт: своя запись в `users` с провайдером Password, связанная с `doctors`. Не смешивается с пациентским аккаунтом Teren (Google/Apple/OTP). Врач как наблюдатель в приложении входит только своим пациентским аккаунтом, это отдельная учётка.
- **D-03:** Регистрация открытая, статус `pending` (решено после подробного разбора): любой может зарегистрироваться, email подтверждается кодом, на регистрацию действует rate limit (в проекте есть `@convex-dev/rate-limiter`, `convex/rateLimit.ts`). До `verified` врач видит только свой профиль и «Заявка на проверке»; сервер блокирует подключение пациентов, приглашения и любой доступ к данным.
- **D-04:** Поля регистрации: ФИО, клиника (свободный текст), специальность, телефон. Сканов документов в форме нет.

**TOTP-защита**
- **D-05:** TOTP настраивается сразу после регистрации: форма → код из email → QR и первый код TOTP → кабинет. Активной учётки врача без TOTP не существует. Без прохождения 2FA в кабинет не попасть (критерий 2).
- **D-06:** Потеря телефона: только сброс админом Teren после ручной проверки личности. Кодов восстановления нет. После сброса врач настраивает TOTP заново.
- **D-07:** TOTP запрашивается при каждом входе, сессия живёт до 12 часов. «Доверенного устройства» нет.

**Верификация, клиника, роли**
- **D-08:** Верифицирует врачей только команда Teren (платформенный администратор). Это отдельная роль, не входящая в `owner/doctor/admin` клиники. Слово «администратор» в критерии 3 роадмапа = платформенный админ Teren, «admin» в роли клиники = права внутри клиники.
- **D-09:** Интерфейс верификации — раздел `/admin` в TerenDesk: вход с обязательным TOTP, список заявок, карточка врача, «Подтвердить» / «Отклонить», сброс 2FA, привязка к клинике.
- **D-10:** Документы врача проверяются вне сайта: админ связывается по телефону или email. Документы в Convex не хранятся.
- **D-11:** Клинику как сущность заводит только Teren вручную. Врач при регистрации пишет клинику свободным текстом, админ при верификации привязывает его к заведённой клинике (или заводит новую). Список клиник регистрирующимся не показывается.
- **D-12:** Роли клиники `owner`, `doctor`, `admin` в этой фазе только заводятся и проверяются шлюзом. Права внутри клиники и UI управления составом (приглашение врачей, смена роли) — позже. Состав и роли меняет только Teren в `/admin`.
- **D-13:** Один врач состоит ровно в одной клинике. Исключение (две клиники) — вручную, позже.

**Шлюз доступа и аудит**
- **D-14:** Единый шлюз — обёртка для всех функций врача. Все функции `convex/doctor/*` создаются только через общий wrapper (`customQuery` / `customMutation` из `convex-helpers`, библиотека уже в проекте). Wrapper проверяет: сессия с пройденным TOTP, `doctors.status = verified`, роль клиники, активная связь с пациентом поверх `assertObserverAccess`. Функции врача без wrapper не должны существовать; нужна проверка в CI (по образцу `scripts/checks/observerGate.check.mjs`).
- **D-15:** Чтение данных пациента сайтом логируется на каждое чтение. Страницы TerenDesk читают данные на сервере Next.js (`fetchQuery`/`fetchMutation`), аудит пишется в том же запросе. Следствие: функции чтения данных пациента для врача делаются **мутациями** (читают и пишут аудит атомарно), иначе браузер врача мог бы обратиться к query напрямую в обход журнала. Реактивных обновлений на сайте нет (обновление перезагрузкой или опросом).
- **D-16:** Аудит пишет: успешные чтения данных пациента, отказы в доступе, входы и события 2FA (вход, ошибка кода, настройка TOTP, выход) и действия админа Teren (верификация/отказ, сброс 2FA, привязка к клинике, смена роли: кто, кого, что изменил, когда). В записях только id, тип события и время, без значений медицинских данных (как в Фазе 79, ASVS V7).
- **D-17:** Хранение: одна таблица `accessLogs` из Фазы 79, расширяется для событий врача (чтения пациентов). Для событий входа, 2FA и админских действий — отдельная таблица `auditEvents`.

**Домен и репозиторий (добавлено 2026-11-23)**
- **D-18:** Домен сайта — `terenai-desk.kz`. Ссылки-приглашения Фазы 81 будут вида `https://terenai-desk.kz/i/<токен>`. Домен и email-адрес отправителя (Resend) для писем врачам нужно согласовать с зоной `.kz` (SPF/DKIM для отправки).
- **D-19:** Удалённый репозиторий — `https://github.com/ErkinSmatov/TerenAI-Desk.git` (локально `/Users/smatov/GitLab/TerenDesk`, сейчас пуст, без коммитов). В плане предусмотреть привязку `origin` и первый push только по явному подтверждению пользователя.

### Claude's Discretion
- Лимиты попыток ввода TOTP и пароля, блокировка при переборе.
- Шифрование TOTP-секрета в базе (ключ в env Convex).
- Как заводится платформенный админ Teren: флаг через internal-мутацию, вход тоже с обязательным TOTP.
- Хостинг Next.js, окружения dev/prod, какой Convex-деплоймент обслуживает сайт (не обсуждалось). Домен (`terenai-desk.kz`) и репозиторий известны, см. D-18, D-19. Выбрать разумные значения и вынести в план как явный шаг, при необходимости спросить пользователя.
- Детали интеграции Convex Auth с Next.js (токены в httpOnly cookies, middleware).
- Отказ в верификации: текст, уведомления врачу, отзыв `verified`.
- Политика паролей и стойкость токена сброса пароля.

### Deferred Ideas (OUT OF SCOPE)
- UI управления составом клиники (приглашение врачей, смена роли owner) и права ролей внутри клиники.
- Врач в нескольких клиниках (исключение вручную).
- Коды восстановления TOTP и «доверенное устройство».
- Экран «Кто смотрел мои данные» для пациента (из Фазы 79).
- Реактивные обновления данных на сайте (при выбранной серверной модели чтения их нет).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DAUTH-01 | Врач регистрируется и входит в TerenDesk с обязательным TOTP | Провайдер `Password` с `id: "doctor-password"`, `verify` (код из email) и `reset`; TOTP-таблицы и сессия 2FA, привязанная к `authSessionId`; Next.js middleware + cookies; раздел «Architecture Patterns» 1-3 |
| DAUTH-02 | `pending`-врач не может подключать пациентов до верификации админом | Уровни wrapper-а (`verifiedDoctorFunction` блокирует `pending/rejected`), админский `adminFunction` и мутации верификации; Pattern 2 и 4 |
| DAUTH-03 | Клиника и роли `owner/doctor/admin` заведены | Таблица `clinics`, поля `clinicId` и `clinicRole` в `doctors`, привязка в `/admin`; Pattern 4 |
| DAUTH-04 | Доступ врача к пациенту через единый шлюз с аудитом | `customQuery/customMutation`-wrapper над `assertObserverAccess`, `auditEvents` + расширение `accessLogs`, CI-проверка `doctorGate.check.mjs`; Pattern 2, Pitfall 1 |
</phase_requirements>

## Summary

Фаза состоит из двух частей: (1) бэкенд в репозитории CalYo (`convex/doctor/*`, `convex/admin/*`, новые таблицы, провайдер Password, wrapper-ы шлюза) и (2) новый репозиторий TerenDesk (Next.js 16 App Router, Tailwind 4, shadcn/ui) без собственного Convex-бэкенда: он ходит в тот же деплоймент. Решающая архитектурная идея: пароль даёт обычную сессию Convex Auth, а «2FA пройден» хранится на сервере отдельной записью, привязанной к `authSessionId` из JWT (`getAuthSessionId`). Каждый вход создаёт новую сессию, поэтому «TOTP при каждом входе» (D-07) получается сам собой, а 12 часов = `expiresAt` в этой записи. Любая функция врача без пройденного TOTP отказывает на сервере, а не только в UI.

Критичных находок три. (a) **`@convex-dev/auth` нельзя обновлять до 2.x** на общем деплойменте: 2.0.0 вышел 2026-11-12 и является переписанной библиотекой (Convex-компоненты, другие точки входа `methods/email-password`), а у приложения CalYo стоит 0.0.90; оставаться на 0.0.90 (пин) в обоих репозиториях. (b) **Слияние аккаунтов по email**: Convex Auth по умолчанию линкует нового пользователя к существующему с подтверждённым тем же email (проверено по `dist/server/implementation/users.js`); без защиты врач, зарегистрировавшийся на email пациента (или наоборот, пациент через Google на email врача), окажется в одной записи `users`, что ломает D-02. Решение: `callbacks.createOrUpdateUser` для провайдера врача создаёт `users` без `email` (email хранится в `doctors`). (c) **Мутация, бросившая исключение, откатывает записи**: аудит отказов и счётчик ошибок TOTP нельзя писать перед `throw`; wrapper обязан возвращать `{ ok:false, code }` (тот же приём, что уже зафиксирован в `observerGate.check.mjs` для `redeemCode`).

Id провайдера `"password"` в CalYo уже занят тестовым `ConvexCredentials` (App Store reviewer); врачебному провайдеру нужен другой id.

**Primary recommendation:** Пин `@convex-dev/auth@0.0.90`; добавить `Password({ id: "doctor-password", verify, reset, profile })` с отдельными 8-значными Resend-провайдерами; 2FA-состояние в таблице `doctorSessions` по `authSessionId`; все функции `convex/doctor/*` и `convex/admin/*` строить только через четыре wrapper-а из `convex/doctor/gateway.ts`, отказы возвращать значением и писать в `auditEvents`; TerenDesk вызывает бэкенд через вручную типизированные `makeFunctionReference` и сервер Next.js с токеном из cookies.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Регистрация, пароль, подтверждение email, сброс пароля | API / Backend (Convex Auth) | Frontend Server (Server Actions вызывают `signIn`) | Пароли, коды и сессии живут только в Convex |
| Хранение токена сессии | Frontend Server (httpOnly cookies, middleware/proxy) | — | Токен не должен быть доступен JS браузера |
| Проверка и выдача TOTP, шифрование секрета | API / Backend | — | Секрет и проверка кода только на сервере; клиент получает URI лишь на время QR |
| Рендер QR-кода | Browser / Client | — | URI уже у клиента; `qrcode.react` без сетевых вызовов |
| Решение «можно ли в кабинет» (2FA пройден, статус, роль) | API / Backend (wrapper) | Frontend Server (редирект по `getMyStage`) | Редирект в Next.js — только UX; авторитет у wrapper-а |
| Верификация врача, клиники, роли, сброс 2FA | API / Backend (`convex/admin/*`) | Browser (UI `/admin`) | Платформенный админ, TOTP обязателен, аудит |
| Аудит | API / Backend (запись в той же транзакции) | — | Атомарность с действием; клиент не может обойти |
| Чтение данных пациента (Фаза 82, но шлюз строится сейчас) | API / Backend (мутация + аудит) | Frontend Server (Server Action / route POST) | D-15 |
| Хостинг сайта, TLS, домен | CDN / Static + Frontend Server (Vercel) | — | Next.js; домен `terenai-desk.kz` |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| next | 16.4.6 `[VERIFIED: npm view next version]` | Сайт, App Router, Server Actions | Требование критерия 1 |
| react / react-dom | 19.x | UI | peer next 16 |
| typescript | 5.x | Типы | Требование |
| tailwindcss | 4.3.5 `[VERIFIED: npm view]` | Стили | Требование |
| shadcn (CLI) | 4.23.0 `[VERIFIED: npm view]` | Компоненты UI (копируются в репозиторий) | Требование |
| convex | 1.51.0 в registry; в CalYo ^1.27.3 (установлено 1.27.3) `[VERIFIED: npm view, package.json]` | Клиент/сервер | В TerenDesk взять ту же minor-линию, что и в CalYo, либо поднять обе одновременно |
| @convex-dev/auth | **0.0.90 (пин, не 2.x)** `[VERIFIED: node_modules CalYo; npm view: 2.1.0 latest, 2.0.0 от 2026-11-12]` | Password, сессии, `@convex-dev/auth/nextjs` | Совместимость с общим деплойментом |
| convex-helpers | ^0.1.104 (в CalYo; registry 0.1.136) `[VERIFIED]` | `customQuery/customMutation/customCtx` для шлюза | D-14 |
| @convex-dev/rate-limiter | ^0.3.0 (в CalYo) `[VERIFIED: package.json]` | Лимиты регистрации/TOTP | Уже подключён |
| resend | уже в CalYo | Письма | Уже подключён |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| otpauth | 9.x (registry: 4.2.0 по `npm view otpauth version`; уточнить при установке) `[ASSUMED]` | RFC 6238 TOTP: генерация секрета, `otpauth://` URI, валидация с окном | Бэкенд (Convex V8-runtime, без `"use node"`, зависит только от `@noble/hashes`); проверить spike-ом |
| qrcode.react | 4.2.0 `[ASSUMED]` | Клиентский QR из URI | Страница настройки TOTP |
| zod | 4.x `[ASSUMED]` | Валидация полей регистрации в `profile()` и Server Actions | Везде, где вход пользователя |
| vitest + convex-test + @edge-runtime/vm | vitest 4.6.7 (по `npm view vitest version` вернулось 4.6.7), convex-test 0.0.73 `[VERIFIED: npm view]` | Тесты шлюза | Wave 0 в CalYo |

Примечание по версиям: `npm view otpauth version` вернул `4.2.0`, а `npm view otpauth time.modified` отдельно не подтверждён; вывод `npm view` в этой сессии был сокращён. Планировщик обязан выполнить `npm view otpauth version dependencies scripts.postinstall` перед установкой.

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| otpauth | WebCrypto HMAC-SHA1 вручную (~25 строк) | Нет зависимости, но «не писать свою крипто-обвязку»; otpauth предпочтителен |
| TOTP-таблицы своими руками | Better Auth `twoFactor` plugin | Потребует смены всей системы аутентификации; противоречит D-01/D-02 |
| `@convex-dev/auth@2.x` | — | Переписанная библиотека, ломает мобильное приложение на общем деплойменте; НЕ использовать в этой фазе |
| Next.js 16 | Next.js 15.5.x | Fallback, если spike покажет несовместимость `convexAuthNextjsMiddleware` из 0.0.90 с Next 16 |

**Installation (TerenDesk):**
```bash
npx create-next-app@latest . --ts --tailwind --app --eslint --src-dir=false --import-alias "@/*"
npx shadcn@latest init
npm i convex@<как в CalYo> @convex-dev/auth@0.0.90 @auth/core@0.37.0 zod qrcode.react
npm i -D vitest
```
Серверные пакеты (`otpauth`) ставятся в **CalYo**, не в TerenDesk.

**Version verification:** выполнено `npm view` для next, @convex-dev/auth, convex, convex-helpers, otpauth, tailwindcss, shadcn, @convex-dev/rate-limiter, convex-test, vitest, qrcode.react, zod. Peer-зависимости `@convex-dev/auth@0.0.90`: react ^18.2||^19, convex ^1.17.0, @auth/core ^0.37.0 (next не заявлен).

## Package Legitimacy Audit

slopcheck недоступен (в окружении нет `pip`; `pip3` есть, но установка slopcheck не выполнялась). По протоколу все новые пакеты помечены `[ASSUMED]`: планировщик обязан поставить `checkpoint:human-verify` перед первой установкой каждого.

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| next, react, tailwindcss, shadcn, zod, vitest | npm | годы, общеизвестные | очень высокие | официальные | не запускался | Approved by reviewer (общеизвестные), human-verify формально |
| @convex-dev/auth, convex, convex-helpers, @convex-dev/rate-limiter | npm | уже установлены в CalYo | — | github.com/convex/convex-auth и др. | не запускался | Уже в проекте, не новые |
| otpauth | npm | не проверен | не проверен | не проверен | не запускался | `[ASSUMED]` — human-verify (`npm view otpauth repository.url scripts.postinstall`) |
| qrcode.react | npm | не проверен | не проверен | не проверен | не запускался | `[ASSUMED]` — human-verify |
| convex-test, @edge-runtime/vm | npm | не проверен | не проверен | официальный convex-test | не запускался | `[ASSUMED]` — human-verify |

**Packages removed due to slopcheck [SLOP] verdict:** none (проверка не выполнялась)
**Packages flagged as suspicious [SUS]:** none; postinstall у otpauth: пустой результат `npm view otpauth scripts.postinstall` (скрипта нет)

## Architecture Patterns

### System Architecture Diagram

```
Браузер врача
   │  (формы, QR через qrcode.react)
   ▼
Next.js (Vercel, terenai-desk.kz)
   ├─ middleware/proxy: convexAuthNextjsMiddleware ── проксирует /api/auth, обновляет JWT,
   │                                                   токены в httpOnly cookies
   ├─ Server Actions / Server Components ── token = convexAuthNextjsToken()
   │        │ fetchQuery / fetchMutation (token)
   ▼        ▼
Convex (ОДИН деплоймент с мобильным приложением CalYo)
   ├─ Convex Auth: provider "doctor-password" (signUp/signIn/reset/verify, Resend 8 цифр)
   │       └─ callbacks.createOrUpdateUser: doctor-провайдер -> users БЕЗ email, без линковки
   ├─ convex/doctor/auth.*    ── tier "authedOnly": getMyStage, completeRegistration,
   │                              beginTotpEnrollment, confirmTotpEnrollment, verifyTotp
   ├─ convex/doctor/*         ── tier "verifiedDoctor": (Фазы 81-84) -> assertObserverAccess
   ├─ convex/admin/*          ── tier "platformAdmin": verify/reject/resetTotp/linkClinic/setRole
   │
   └─ gateway.ts (customQuery/customMutation)
        1. getAuthUserId + getAuthSessionId (JWT)  -> нет: Unauthorized
        2. authSessions.get(sessionId) существует
        3. doctorSessions[sessionId].expiresAt > now (2FA пройден)  -> иначе {ok:false,"2fa_required"} + audit
        4. doctors.status == "verified" (+ clinicId, clinicRole)     -> иначе {ok:false,"not_verified"} + audit
        5. (для данных пациента) assertObserverAccess -> accessLogs / auditEvents
   Таблицы: doctors(+), clinics, doctorTotp, doctorSessions, platformAdmins, auditEvents, accessLogs(+)
```

### Recommended Project Structure

CalYo (бэкенд):
```
convex/
├── doctor/
│   ├── gateway.ts          # wrapper-ы: authedOnly / doctorFunction / verifiedDoctorFunction / adminFunction
│   ├── auth/               # getMyStage, completeRegistration, TOTP-мутации (tier authedOnly)
│   └── (Фазы 81+)          # только через verifiedDoctorFunction
├── admin/                  # listPending, verifyDoctor, rejectDoctor, resetTotp, linkClinic, setRole, createClinic
├── doctor/ResendDoctorOTP.ts  # 8 цифр, verify; ResendDoctorReset.ts — reset (и/или токен длиннее)
├── tables/{clinics,doctorTotp,doctorSessions,platformAdmins,auditEvents}.ts
└── utils/totpCrypto.ts     # AES-256-GCM (WebCrypto) для секрета
scripts/checks/doctorGate.check.mjs
```
TerenDesk:
```
app/
├── (auth)/sign-in, sign-up, verify-email, reset-password, totp-setup, totp
├── (cabinet)/              # layout: серверная проверка getMyStage -> редирект
├── admin/                  # то же, + стадия platformAdmin
└── api/ (при необходимости route handlers)
lib/convexApi.ts            # makeFunctionReference с ручными типами (см. Pattern 6)
middleware.ts (или proxy.ts)
```

### Pattern 1: Провайдер врача, отделённый от пациентов и тестового "password"
**What:** `Password({ id: "doctor-password", verify, reset, profile, validatePasswordRequirements })`. `id` задокументирован как позволяющий несколько Password-провайдеров (`PasswordConfig.id`, `[VERIFIED: dist/providers/Password.d.ts]`). Id `"password"` занят в `convex/auth.ts` (`ConvexCredentials id:"password"` для тестового пользователя ревью), использовать его нельзя.
**Flow:** `signIn("doctor-password", formData)` с `flow=signUp | signIn | reset | reset-verification | email-verification` `[CITED: labs.convex.dev/auth/config/passwords]`.
**Защита от слияния аккаунтов (обязательно):**
```ts
// convex/auth.ts, callbacks (глобально для деплоймента)
async createOrUpdateUser(ctx, args) {
  if (args.provider.id === "doctor-password" || args.provider.id.startsWith("doctor-")) {
    if (args.existingUserId) return args.existingUserId;
    // email НЕ кладём в users: иначе defaultCreateOrUpdateUser свяжет его с пациентом
    return await ctx.db.insert("users", { name: args.profile.name });
  }
  // для остальных провайдеров - дефолтное поведение + не линковать к doctor-пользователям
  ...
}
```
Дефолтная логика линковки (`users.js`): `shouldLinkViaEmail = emailVerified || provider.type === "email"`, поиск `uniqueUserWithVerifiedEmail`. Для не-врачебных провайдеров дефолт воспроизвести нельзя «вызовом super», поэтому при кастомном `createOrUpdateUser` его надо реализовать целиком (поиск существующего по verified email, patch/insert) `[VERIFIED: чтение users.js]`. Это самое рискованное изменение для мобильного приложения: нужен регрессионный тест входа пациента (Google/Apple/OTP). Альтернатива с меньшим риском: не переопределять callback, а запретить регистрацию врача на email, который уже есть в `users` (проверка в `profile()` для `signUp`) и хранить email врача в `doctors`; обратный случай (пациент входит через Google на email врача) не возникает, если у врача-пользователя в `users` нет email. Планировщик выбирает: **рекомендация — email врача не хранить в `users.email`**, что достигается только через `createOrUpdateUser`; это решение вынесено в Open Questions (Q1) для подтверждения spike-ом. `[ASSUMED]` до spike.
**Нюанс:** `account.providerAccountId` для Password = email, поэтому вход/сброс по email продолжают работать без `users.email`.

### Pattern 2: Шлюз как набор wrapper-ов (convex-helpers)
**What:** четыре уровня в одном файле, единственный источник `query/mutation` для врачебных функций.
```ts
// convex/doctor/gateway.ts
import { customMutation, customQuery, customCtx } from "convex-helpers/server/customFunctions";
import { getAuthUserId, getAuthSessionId } from "@convex-dev/auth/server";
import { mutation, query } from "../_generated/server";

// tier 2: сессия + TOTP, doctors.status не проверяется
// tier 3: + doctors.status === "verified" + clinicId/clinicRole
// tier 4: platformAdmin + TOTP
```
Правила:
1. `userId` и `sessionId` только из JWT, никогда из аргументов.
2. Отказ = **возвращаемое значение** `{ ok:false, code }`, не `throw` (иначе откат аудита и rate limiter, Pitfall 1). Для query-функций отказ без аудита допустим только у read-only «статусных» функций (`getMyStage`); всё остальное врача — мутации (D-15).
3. После проверок wrapper кладёт в `ctx` `{ userId, sessionId, doctor, clinic }`; данные пациента читаются только через `assertObserverAccess(ctx, patientId)` до первого `ctx.db` по данным пациента (инвариант `observerGate.check.mjs`).
4. Аудит успеха/отказа пишется внутри wrapper-а, а не в каждой функции.
`[CITED: convex-helpers customFunctions — запись в README пакета; подтвердить через ctx7/Context7 при реализации]`; сигнатуры `customCtx` в CalYo проверить по установленной версии 0.1.104.

### Pattern 3: 2FA-состояние привязано к `authSessionId`
**What:** таблица `doctorSessions { sessionId: v.id("authSessions"), userId, verifiedAt, expiresAt }` с индексом `bySessionId`. `verifyTotp` (tier authedOnly) проверяет код, пишет строку с `expiresAt = now + 12h`. Wrapper проверяет `expiresAt > now` и что `authSessions` с этим id всё ещё существует (выход/инвалидация сессии отзывают 2FA). Каждый новый вход создаёт новую сессию, поэтому 2FA запрашивается заново (D-07) без дополнительной логики. `getAuthSessionId` экспортируется из `@convex-dev/auth/server` 0.0.90 `[VERIFIED: server/index.d.ts]`.
**Не** менять `session.totalDurationMs` в `convexAuth({...})`: настройка глобальна и затронет пациентов. 12 часов обеспечивает `expiresAt`.
**Стадии (`getMyStage`):** `needs_profile` (нет строки `doctors`) → `needs_totp_setup` → `needs_totp` → `ready`; плюс `status` (`pending|verified|rejected`). Прерванная регистрация возобновляется с нужного шага.
**TOTP:** SHA-1, 6 цифр, период 30 с, окно ±1 шаг (RFC 6238 defaults). Хранить `lastUsedStep` и отклонять код с `step <= lastUsedStep` (защита от повтора). Секрет 20 байт, шифрование AES-256-GCM (WebCrypto доступен в Convex V8-runtime), ключ `TOTP_ENC_KEY` (base64, 32 байта) в env Convex, AAD = `userId`, `iv` хранится рядом. Подтверждение настройки: до первого верного кода запись `confirmedAt` пуста, а `needs_totp_setup` остаётся.
**Лимиты:** `rateLimiter` ключ `totp:${userId}`, например 5 неверных за 15 минут; при превышении возвращать `{ok:false, code:"locked"}`. Вызов `rateLimiter.limit` и запись счётчика допустимы только если после них мутация не бросает.

### Pattern 4: Модель данных
- `doctors` расширяется (поля **optional** либо миграция через `@convex-dev/migrations`, он подключён): `email`, `phone`, `specialty`, `requestedClinic` (свободный текст из D-04; существующее `clinic` оставить для обратной совместимости LINK-05 и `observerSummary.ts`), `clinicId?: Id<"clinics">`, `clinicRole?: owner|doctor|admin`, `status: pending|verified|rejected` (добавить литерал; проверить `observerSummary.ts` и приложение: показывают метку только при `verified`), `verifiedAt?`, `verifiedBy?`, `createdAt`.
- Существующие строки `doctors` из Фаз 78–79 привязаны к **пациентским** аккаунтам приложения; они остаются как есть (не мигрировать в веб-врачей), см. Open Questions Q2.
- `clinics { name, createdAt, createdBy }`, индекс по имени.
- `platformAdmins { userId, createdAt }`, создаётся только `internalMutation` (`npx convex run`), вход админа проходит те же 2FA-стадии.
- `doctorTotp { userId, secretCipher, iv, confirmedAt?, lastUsedStep, failedCount, lockedUntil? }`, индекс `byUserId`.
- `auditEvents { actorUserId?, targetUserId?, event: union литералов, at, meta?: небольшие коды/id без медданных }`, индексы `byActorAndAt`, `byTargetAndAt`. Для событий **до** входа (signUp, неудачный пароль) actor может отсутствовать.
- `accessLogs` (Фаза 79): добавить optional `channel: "app"|"web"` и `outcome: "granted"|"denied"`; существующие индексы и записи совместимы. Чтения пациентов появятся в Фазе 82, в Фазе 80 шлюз и тип события готовятся и тестируются на фикстурах.
- Все изменения схемы **аддитивные**: деплой из CalYo уходит в тот же прод, что и мобильное приложение.

### Pattern 5: Next.js-интеграция
- `convexAuthNextjsMiddleware` + `createRouteMatcher` + `nextjsMiddlewareRedirect`, токен: `convexAuthNextjsToken()` → `fetchQuery/fetchMutation(..., { token })`, `cookieConfig: { maxAge }` задаёт срок cookie, иначе cookie сессионная `[CITED: labs.convex.dev/auth/authz/nextjs]`. Для Next 16 файл `middleware` переименован в `proxy` (Node-runtime по умолчанию, `middleware.ts` deprecated, но работает) `[CITED: общие guides по Next 16; подтверждения от Convex нет]`. Совместимость 0.0.90 с Next 16 не подтверждена: **spike в Wave 0**, fallback Next 15.5.x.
- Защита маршрутов в middleware — только UX; реальное решение принимает wrapper. Серверный layout кабинета вызывает `getMyStage` и редиректит.
- Из доков: на `GET` нельзя вызывать побочные эффекты; мутации — только в Server Actions и `POST` route handlers, аутентификация вне GET — только same-origin. Для Фазы 80 мутации (verify TOTP, регистрация, админские действия) вызывать только из Server Actions. Для Фазы 82 (чтение пациента = мутация): не вызывать `fetchMutation` из рендера `page.tsx` (prefetch `<Link>` и двойной рендер в dev создали бы ложные записи аудита); использовать Server Action/POST при открытии карточки. Зафиксировать как ограничение для планов Фазы 82.
- Cookie: сессия Next-кабинета, `SameSite=Lax`, `Secure`, `httpOnly` (по умолчанию в библиотеке), заголовки безопасности (CSP, HSTS, `X-Frame-Options`, `Referrer-Policy`) в `next.config`.

### Pattern 6: Подключение `api` из CalYo к TerenDesk (выбор за планировщиком, рекомендация)
Сгенерированный `_generated/api.d.ts` ссылается на модули CalYo и в отдельном репозитории не компилируется. Рекомендация: `lib/convexApi.ts` с `makeFunctionReference<"mutation", Args, Ret>("doctor/auth:verifyTotp")` и вручную описанными типами для ~15 функций Фазы 80; в CalYo добавить скрипт-проверку, что список имён в TerenDesk совпадает с `npx convex function-spec` (контрактный тест). Альтернативы: git-submodule/пакет с d.ts (тяжелее), путь через `tsconfig paths` на `../CalYo` (не работает в CI/Vercel). `[ASSUMED]`, MEDIUM.

### Pattern 7: Хостинг и окружения (Claude's Discretion, рекомендация)
Vercel для Next.js (домен `terenai-desk.kz` привязывается в Vercel, DNS у регистратора `.kz`). Сайт обслуживает тот же Convex-деплоймент (prod) по D-… ролевому решению «один деплоймент»; для разработки — dev-деплоймент CalYo. Env Next.js: `NEXT_PUBLIC_CONVEX_URL`. Env Convex: `AUTH_RESEND_KEY` (есть), `TOTP_ENC_KEY`, `SITE_URL=https://terenai-desk.kz`, `JWT_PRIVATE_KEY`/`JWKS` (уже настроены Convex Auth). Отправитель писем: сейчас `sign-in@terenaiapp.com` (домен приложения); для врачей решить, использовать ли его же (проще, SPF/DKIM уже есть) или завести адрес на `terenai-desk.kz` (нужна верификация домена в Resend). Это шаг плана с вопросом к пользователю.

### Anti-Patterns to Avoid
- **`throw` после записи аудита/лимитера:** откатит запись. Возвращать `{ok:false}`.
- **Проверка 2FA только в middleware Next.js:** обходится прямым вызовом Convex из браузера с JWT. Только wrapper.
- **Раздельные `query` для чтения данных пациента:** обходят аудит (D-15). Только мутация через wrapper.
- **Хранить TOTP-секрет открытым или логировать `otpauth://` URI.**
- **Использовать `signIn("password")`:** это тестовый провайдер ревьюера.
- **Менять `session.totalDurationMs` глобально.**
- **Принимать `userId/doctorId/patientId` как «кто я» из аргументов.** Целевой пациент передаётся, актор — только из сессии.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Хеширование паролей, сессии, refresh, подтверждение email, сброс | Свой auth | Convex Auth `Password` (Scrypt, rate limit неудачных попыток встроен) `[CITED: Convex Auth docs]` | Много тонких ошибок |
| TOTP-алгоритм (HOTP/TOTP, base32, окно) | Свой HMAC-код | `otpauth` | RFC 6238 краевые случаи |
| Обёртки с контекстом | Ручное повторение проверок в каждой функции | `convex-helpers` `customQuery/customMutation` | Единая точка (D-14) |
| Лимиты | Свои счётчики | `@convex-dev/rate-limiter` | Уже в проекте |
| QR | Своя генерация | `qrcode.react` | |
| Шифрование секрета | Свой шифр | WebCrypto AES-GCM | Стандарт |
| Токены cookies в Next | Свой cookie-код | `@convex-dev/auth/nextjs` | httpOnly, refresh |

**Key insight:** сложность фазы не в отдельных библиотеках, а в **инвариантах**: «нет пути к данным врача мимо wrapper-а» и «нет пути в кабинет без TOTP». Они держатся на wrapper-е, статической CI-проверке и тестах отказов.

## Runtime State Inventory

Фаза в основном greenfield, но меняет общий прод-деплоймент мобильного приложения, поэтому инвентарь актуален для общих сущностей:

| Category | Items Found | Action Required |
|----------|-------------|-----------------|
| Stored data | `doctors`: ручные строки Фаз 78–79 на пациентских аккаунтах; `users` общая таблица; `accessLogs` существующие записи | Новые поля optional; существующие строки не трогать; индексы аддитивно; `deleteUser.ts` и `observerSummary.ts` учесть при расширении `doctors` (каскад удаления для новых таблиц врача при удалении пользователя) |
| Live service config | Resend: домен отправителя `terenaiapp.com`; Convex env | При смене отправителя на `terenai-desk.kz` верифицировать домен в Resend (SPF/DKIM) |
| OS-registered state | None — verified: ничего не регистрируется на ОС | — |
| Secrets/env vars | Новый `TOTP_ENC_KEY` (Convex), `NEXT_PUBLIC_CONVEX_URL` (Vercel); `AUTH_RESEND_KEY` существует | Завести ключи dev и prod отдельно; ключ не терять (потеря = сброс 2FA всем) |
| Build artifacts | `convex/_generated` CalYo пересоздаётся `convex dev/codegen` | После добавления модулей перегенерировать; TerenDesk от него не зависит (Pattern 6) |

## Common Pitfalls

### Pitfall 1: Аудит отказа откатывается вместе с `throw`
**What goes wrong:** wrapper пишет `auditEvents` и бросает `Forbidden` — запись пропадает; счётчик ошибок TOTP тоже.
**Why:** мутация Convex атомарна, исключение откатывает транзакцию.
**How to avoid:** отказ возвращается значением (`{ok:false, code}`); бросать только для программных ошибок и «нет JWT». Добавить в CI-проверку: в `gateway.ts` между записью аудита отказа и `return` нет `throw`.
**Warning signs:** отказ есть в UI, в `auditEvents` его нет.

### Pitfall 2: Слияние `users` врача и пациента по email
См. Pattern 1. **Warning signs:** `users` строка с `emailVerificationTime`, у которой есть и `authAccounts.provider="google"`, и `"doctor-password"`.

### Pitfall 3: Конфликт id провайдера `"password"`
Существует тестовый провайдер с id `password`. Использовать `doctor-password`; не менять существующий (ревью App Store).

### Pitfall 4: `afterUserCreatedOrUpdated` создаёт `profiles` для каждого пользователя
Врач получит пустой пациентский профиль. Пропускать для `provider.id` врача (или принять как безвредное, но тогда нужны правила удаления). Решить в плане.

### Pitfall 5: Существующий OTP 4 цифры
`ResendOTP` (4 цифры, 15 мин) нельзя использовать для `verify`/`reset`. Новые Email-провайдеры: `generateVerificationToken` 8 цифр (или длиннее/буквенно-цифровой для reset), `maxAge` 15 минут для verify, 10–15 минут для reset; отправка текстом на русском. Конфликт id: `id: "doctor-verify"`, `"doctor-reset"`.

### Pitfall 6: Регистрация без rate limit и перебор
`profile()` вызывается на каждом flow и получает action-ctx: на `signUp` вызывать `ctx.runMutation(internal…checkSignUpLimit, { email })` (и глобальный лимит как `otpSendGlobal`). Для письма с кодом лимитировать отправки на email (иначе спам чужих ящиков). Не раскрывать, занят ли email (одинаковый ответ).

### Pitfall 7: Утечка секрета TOTP
`beginTotpEnrollment` возвращает URI один раз; повторный вызов до подтверждения перегенерирует секрет; после подтверждения — отказ (`already_enrolled`). Не писать URI в логи (`logError` в проекте!), не класть в аудит и в `meta`.

### Pitfall 8: Возобновление прерванной регистрации
Пользователь с подтверждённым email, но без `doctors`/TOTP: все функции кроме tier authedOnly должны отказывать, UI вести по `getMyStage`.

### Pitfall 9: Сессия и выход
`signOut` удаляет `authSessions`; wrapper проверяет существование сессии, поэтому `doctorSessions` не нужен отдельной очистки (мусор подчищать cron-ом или игнорировать). Аудит выхода (D-16) писать из Server Action до вызова `signOut`.

### Pitfall 10: Schema push портит прод приложения
Деплой CalYo = деплой для приложения. Только аддитивные изменения, optional-поля, новые литералы в union в `status` могут сломать клиенты, если они используют `Doc<"doctors">["status"]` в exhaustive switch (проверить `observerSummary.ts`).

### Pitfall 11: `convex-test` и Convex Auth
Convex Auth в convex-test не гоняют целиком; тестировать wrapper через `t.withIdentity({ subject: \`${userId}|${sessionId}\` })` с заранее вставленными `users`/`authSessions`. Формат `subject` подтвердить по реализации `getAuthSessionId` в 0.0.90. `[ASSUMED]`

### Pitfall 12: Next.js 16 и 0.0.90
Версия peer не включает next; поведение middleware-библиотеки под Next 16 `proxy.ts` не подтверждено. Spike первым.

## Code Examples

### Провайдер Password для врача
```ts
// Source: labs.convex.dev/auth/config/passwords + dist/providers/Password.d.ts (0.0.90)
import { Password } from "@convex-dev/auth/providers/Password";
Password({
  id: "doctor-password",
  verify: ResendDoctorVerify,           // Email({ id:"doctor-verify", 8 цифр })
  reset: ResendDoctorReset,
  profile(params, ctx) {
    // zod: email (нормализация toLowerCase), только для flow signUp: rate limit через ctx.runMutation
    return { email, name: fullNameOrUndefined };
  },
  validatePasswordRequirements(pw) { /* min 12, не из топ-списка; бросать ConvexError */ },
});
```

### Wrapper (каркас)
```ts
// Source: convex-helpers customFunctions (подтвердить сигнатуры в установленной 0.1.104)
export const verifiedDoctorMutation = customMutation(mutation, {
  args: {},
  input: async (ctx, _args) => {
    const gate = await resolveGate(ctx, "verifiedDoctor"); // вернёт {ok:false,code} либо контекст
    if (!gate.ok) { await writeAudit(ctx, gate); return { ctx: { denied: gate.code }, args: {} }; }
    return { ctx: { ...gate.ctx }, args: {} };
  },
});
```
Практический нюанс: `customMutation` не умеет подменять возвращаемое значение функции; отказ реализуют либо через `ctx.denied` с проверкой в обёртке-билдере `defineDoctorMutation(...)` (который сам вызывает handler только при `ok`), либо `input` бросает `ConvexError` после того, как аудит записан в **отдельной** транзакции (`ctx.scheduler.runAfter(0, internal.audit.write, …)`). Планировщик выбирает: рекомендуется тонкий билдер `defineDoctorMutation({ tier, args, returns, handler })`, внутри которого проверки идут до handler и возвращают `{ ok:false }`. `[ASSUMED]`, проверить прототипом в Wave 0.

### Проверка TOTP с защитой от повтора
```ts
// otpauth (подтвердить API по установленной версии)
const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(s), digits: 6, period: 30, algorithm: "SHA1" });
const delta = totp.validate({ token, window: 1 });   // null | целое смещение
// шаг = Math.floor(now/30000) + delta; отклонить если шаг <= lastUsedStep
```

### Server Action входа второго фактора
```ts
"use server";
import { fetchMutation } from "convex/nextjs";
import { convexAuthNextjsToken } from "@convex-dev/auth/nextjs/server";
export async function submitTotp(formData: FormData) {
  const token = await convexAuthNextjsToken();
  const res = await fetchMutation(verifyTotpRef, { code }, { token });
  // res.ok ? redirect("/") : вернуть код ошибки в форму
}
```

### CI-проверка шлюза (по образцу observerGate.check.mjs)
`scripts/checks/doctorGate.check.mjs` должен утверждать: (1) в `convex/doctor/**` и `convex/admin/**` нет импорта `query|mutation|action` из `_generated/server` (кроме `gateway.ts`); (2) каждый экспорт использует билдер из `gateway`; (3) нет аргументов `userId|doctorId|observerId: v.` в качестве «кто я»; (4) в `gateway.ts` нет `throw` между записью аудита отказа и `return`; (5) в файлах данных пациента `assertObserverAccess` стоит раньше первого `ctx.db`; (6) нет `ctx.db.delete` по `auditEvents`/`accessLogs`; (7) `internalMutation` для `platformAdmins` не экспортируется как публичный. Добавить в `package.json` скрипт `check:doctorGate`.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `middleware.ts` в Next | `proxy.ts` (Next 16, Node runtime) | Next 16 | Нужен spike с Convex Auth 0.0.90 |
| `@convex-dev/auth` 0.0.x (монолит с `authTables`) | 2.x: Convex-компоненты, `methods/*` | 2.0.0 от 2026-11-12 | Не мигрировать в этой фазе, общий деплоймент |

**Deprecated/outdated:** пароль-провайдер `"password"` в CalYo — только тестовый ревьюер, не для врачей.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `convexAuthNextjsMiddleware` из 0.0.90 работает с Next 16 (`middleware.ts` или `proxy.ts`) | Pattern 5 | Нужен откат на Next 15.5 |
| A2 | `createOrUpdateUser` без `email` для врачей не ломает Password-flow (reset/sign-in по providerAccountId=email) и допустим для пациентов (кастомный callback воспроизводит дефолт) | Pattern 1 | Риск регрессии входа пациентов; запасной вариант: запрет регистрации на занятый email |
| A3 | `otpauth` работает в Convex V8-runtime без `"use node"`, API `validate({window})` | Pattern 3 | Перейти на WebCrypto-HMAC или `"use node"` action |
| A4 | Билдер `defineDoctorMutation` с возвратом `{ok:false}` реализуем поверх convex-helpers 0.1.104 | Code Examples | Иной механизм аудита отказов (scheduler) |
| A5 | Формат JWT `subject = userId|sessionId` для `withIdentity` в convex-test | Pitfall 11 | Иной способ имитации сессии в тестах |
| A6 | Vercel как хостинг, использование prod-деплоймента Convex для сайта | Pattern 7 | Решение пользователя |
| A7 | Ручные `makeFunctionReference` вместо общих сгенерированных типов | Pattern 6 | Дрейф контрактов; нужна контрактная проверка |
| A8 | Версии otpauth/qrcode.react/zod (вывод `npm view` сокращён) | Standard Stack | Уточнить при установке |
| A9 | Политика: пароль ≥12 символов, TOTP 5 ошибок/15 мин, reset-токен 8 символов | Pitfall 5/6 | Параметры безопасности требуют подтверждения |

## Open Questions (RESOLVED)

1. **Как изолировать `users` врача от пациентов (Pattern 1)?**
   - Известно: дефолтная логика линкует по verified email, `createOrUpdateUser` глобален.
   - Неясно: стоимость регрессии для входа пациентов при кастомном callback.
   - Рекомендация: Wave 0 spike на dev-деплойменте; вариант B (запрет регистрации на email, существующий в `users`, и пустой `users.email` у врачей) как запасной.
   - **RESOLVED:** spike в плане 80-01, `createOrUpdateUser` и ручная регрессия входа пациентов с checkpoint в плане 80-05.
2. **Судьба `doctors`-строк Фаз 78–79 (пациентские аккаунты наблюдателей)?**
   - Они остаются; веб-врач получает новую строку. Подтвердить с пользователем, нужна ли связь между двумя аккаунтами одного человека (вероятно нет, Фаза 81 решает, под каким аккаунтом создаётся `observerLink`).
   - **RESOLVED:** строки Фаз 78–79 остаются без изменений; веб-врачи отличаются полем `origin: "web"` (план 80-02), связь аккаунтов не делаем.
3. **Отправитель писем:** `sign-in@terenaiapp.com` или адрес на `terenai-desk.kz`? Нужен ответ пользователя и верификация домена в Resend.
   - **RESOLVED:** отправитель из env `DOCTOR_EMAIL_FROM` (по умолчанию `sign-in@terenaiapp.com`); окончательный выбор — checkpoint плана 80-14.
4. **Какой Convex-деплоймент у сайта на dev/prod?** Рекомендация: dev → dev-деплоймент CalYo, prod → prod.
   - **RESOLVED:** принята рекомендация; подтверждается checkpoint-ом плана 80-14.
5. **Версия Convex в TerenDesk:** поднять обе репозитория до одной minor или оставить `^1.27`.
   - **RESOLVED:** версия Convex в TerenDesk фиксируется при установке в плане 80-03, контракт проверяется в плане 80-14.
6. **Нужны ли пароль-политика и тексты отказа/уведомление врачу о решении (email при verify/reject)?** Рекомендация: письмо при verify/reject отдельным Resend-шаблоном, входит в план.
   - **RESOLVED:** `sendDecisionEmail` в плане 80-08.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | Next 16, Convex CLI | ✓ | v22.22.1 | — |
| npm | установка | ✓ | 10.9.4 | — |
| git | репозиторий | ✓ | TerenDesk: ветка main, 0 коммитов, remote не настроен | — |
| python3 / pip3 | slopcheck | ✓ python3, pip3 найдены в PATH (`/opt/homebrew/bin`), `pip` нет | — | `pip3 install slopcheck` до установки пакетов |
| Vercel CLI, gh CLI, pnpm | деплой, push | ✗ (не найдены в PATH) | — | Деплой через Vercel dashboard/GitHub integration; push вручную по подтверждению (D-19) |
| Convex CLI | `convex dev/deploy` | через `npx convex` в CalYo (devDependency) | 1.27.3 | — |
| Resend API key / домен `.kz` | письма врачам | не проверялось | — | Использовать существующий `AUTH_RESEND_KEY` и домен `terenaiapp.com` |

**Missing dependencies with no fallback:** нет блокирующих.
**Missing dependencies with fallback:** Vercel CLI (использовать dashboard), gh (ручной push), slopcheck (повторить через pip3).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | CalYo: нет unit-фреймворка (только `scripts/checks/*.check.mjs` на `node:assert`); добавить vitest + convex-test + @edge-runtime/vm. TerenDesk: vitest (+ опционально Playwright вручную) |
| Config file | none — see Wave 0 (`vitest.config.ts` в CalYo с `environment: "edge-runtime"` для `convex/**`) |
| Quick run command | `node scripts/checks/doctorGate.check.mjs` |
| Full suite command | `npx vitest run && node scripts/checks/doctorGate.check.mjs && node scripts/checks/observerGate.check.mjs && npx tsc --noEmit && npx eslint .` (в CalYo), `npm run build && npx vitest run` (в TerenDesk) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| DAUTH-01 | Без `doctorSessions` или с просроченным `expiresAt` любая doctor-функция возвращает `2fa_required` | unit (convex-test) | `npx vitest run convex/doctor/gateway.test.ts -t "2fa"` | ❌ Wave 0 |
| DAUTH-01 | TOTP: верный код проходит, повтор того же шага отклоняется, 6-я ошибка блокирует | unit | `npx vitest run convex/doctor/totp.test.ts` | ❌ Wave 0 |
| DAUTH-01 | Секрет TOTP в БД зашифрован (в строке нет base32-секрета), расшифровывается с AAD userId | unit | `npx vitest run convex/utils/totpCrypto.test.ts` | ❌ Wave 0 |
| DAUTH-01 | Регистрация → код → профиль → TOTP → кабинет; сессия 12 ч; повторный вход требует TOTP | e2e/manual (Playwright или чек-лист) | manual | ❌ manual |
| DAUTH-02 | `pending` и `rejected` получают `not_verified` на любой verified-функции; после `verifyDoctor` проходят | unit | `npx vitest run convex/doctor/gateway.test.ts -t "status"` | ❌ Wave 0 |
| DAUTH-02 | Не-админ (включая verified-врача) не может вызвать `admin/*` | unit | `npx vitest run convex/admin/admin.test.ts` | ❌ Wave 0 |
| DAUTH-03 | `createClinic`, `linkClinic`, `setRole` пишут `clinicId/clinicRole` и `auditEvents`; роль вне union отклоняется | unit | `npx vitest run convex/admin/admin.test.ts -t "clinic"` | ❌ Wave 0 |
| DAUTH-04 | Каждая функция `convex/doctor/**` и `convex/admin/**` построена через wrapper (статически) | static | `node scripts/checks/doctorGate.check.mjs` | ❌ Wave 0 |
| DAUTH-04 | Отказ (нет 2FA / не verified / нет связи) создаёт строку аудита и не откатывается | unit | `npx vitest run convex/doctor/gateway.test.ts -t "audit"` | ❌ Wave 0 |
| DAUTH-04 | Доступ к пациенту без active `observerLink` отказывает (поверх `assertObserverAccess`) | unit | `npx vitest run convex/doctor/gateway.test.ts -t "link"` | ❌ Wave 0 |
| (регресс) | Вход пациента (Google/Apple/OTP) не линкуется с `doctor-password`-пользователем | unit/manual на dev | `npx vitest run convex/auth.test.ts` или ручной чек-лист | ❌ Wave 0 |
| Критерий 1 | TerenDesk собирается и деплоится | build | `npm run build` в TerenDesk, затем деплой Vercel | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `node scripts/checks/doctorGate.check.mjs` и `npx tsc --noEmit`, плюс `npx vitest run <затронутый файл>`
- **Per wave merge:** полный набор из строки Full suite (оба репозитория)
- **Phase gate:** всё зелёное + ручной e2e-чек-лист (регистрация → TOTP → pending-экран → верификация админом → вход) до `/gsd:verify-work`

### Wave 0 Gaps
- [ ] vitest + convex-test + @edge-runtime/vm в CalYo, `vitest.config.ts`, скрипт `test` в package.json
- [ ] `convex/doctor/gateway.test.ts`, `totp.test.ts`, `admin.test.ts`, `utils/totpCrypto.test.ts`
- [ ] `scripts/checks/doctorGate.check.mjs` и скрипт в `package.json`
- [ ] Spike: Convex Auth 0.0.90 + Next 16 (middleware/proxy), `createOrUpdateUser` для `doctor-password`
- [ ] Каркас TerenDesk: `create-next-app`, shadcn init, vitest, `npm run build` зелёный
- [ ] Фикстуры: врач pending/verified/rejected, платформенный админ, пациент с active/revoked `observerLinks`

## Security Domain

Включено (`security_enforcement: true`, ASVS level 1, блокировка при `high`).

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Convex Auth Password (Scrypt), код подтверждения email, TOTP (RFC 6238), политика пароля, rate limit попыток, одинаковые ответы при занятом email |
| V3 Session Management | yes | JWT + refresh в httpOnly/Secure/SameSite cookies, 2FA-запись по `authSessionId` с TTL 12 ч, проверка существования `authSessions` |
| V4 Access Control | yes | Единый wrapper: сессия + 2FA + статус + роль + `assertObserverAccess`; админские функции только платформенным админам; CI-проверка |
| V5 Input Validation | yes | zod на Server Actions и в `profile()`, Convex validators `v.*` в каждой функции, лимиты длины полей (по образцу `createDoctor` MAX_LEN) |
| V6 Cryptography | yes | AES-256-GCM (WebCrypto) для секрета TOTP, ключ в env Convex, AAD; не писать свои примитивы |
| V7 Logging | yes | `auditEvents`/`accessLogs`: только id, тип, время; без значений мед. данных, паролей, кодов, TOTP-URI |
| V8/V9 | частично | Только HTTPS (HSTS), без хранения секретов в `NEXT_PUBLIC_*` |

### Known Threat Patterns for Next.js + Convex Auth

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Обход 2FA прямым вызовом Convex с JWT | Elevation of Privilege | 2FA проверяется в wrapper на сервере, не в middleware |
| BOLA/IDOR на данных пациента | Information Disclosure | `assertObserverAccess`, актор только из сессии |
| Слияние аккаунтов врача и пациента по email | Spoofing / Elevation | `createOrUpdateUser` для `doctor-*` провайдеров, нет `users.email` |
| Перебор пароля/TOTP/кода email | Spoofing | Встроенный лимит Convex Auth + `rateLimiter` на TOTP и signUp |
| Повтор TOTP-кода | Spoofing | `lastUsedStep` |
| Перебор кода подтверждения | Spoofing | 8 цифр, `maxAge` 15 мин, лимит попыток |
| CSRF на мутациях | Tampering | Только Server Actions/POST, same-origin, `SameSite=Lax`; без побочных эффектов на GET |
| Подделка клиники/роли самим врачом | Elevation | Врач вводит клинику текстом (`requestedClinic`), `clinicId/clinicRole` пишет только `admin/*` |
| Утечка секрета TOTP/URI в логи | Information Disclosure | Не логировать, возвращать один раз, шифрование в БД |
| Удаление/правка аудита | Repudiation | Нет публичных функций изменения `auditEvents/accessLogs`; CI запрещает `ctx.db.delete` по ним |
| Спам-регистрации и письма на чужие ящики | DoS | Rate limit на signUp и отправку, глобальный лимит |
| Clickjacking, XSS | Tampering | CSP, `X-Frame-Options: DENY`, экранирование React по умолчанию |

## Project Constraints (from CLAUDE.md)

- Отвечать пользователю на русском языке (RESEARCH.md и коммуникация; идентификаторы кода по-английски).
- Память проекта: фиксы через GSD; замечания тестера выше бэклога; `.planning/codebase` устарел, tsc/eslint чистые на 2026-11-04 — после изменений держать `tsc --noEmit` и `eslint` чистыми.
- Проектных skills в `.claude/skills/` не обнаружено (каталог отсутствует).

## Sources

### Primary (HIGH confidence)
- Установленный код `@convex-dev/auth@0.0.90` в `/Users/smatov/GitLab/CalYo/node_modules/@convex-dev/auth/dist` (`providers/Password.d.ts`, `server/implementation/users.js`, `server/index.d.ts`, наличие `nextjs/server/proxy.js`)
- Код CalYo: `convex/auth.ts`, `convex/ResendOTP.ts`, `convex/rateLimit.ts`, `convex/utils/observerAuth.ts`, `convex/tables/{doctors,accessLogs}.ts`, `convex/doctors/createDoctor.ts`, `scripts/checks/observerGate.check.mjs`, `package.json`
- https://labs.convex.dev/auth/config/passwords — flows signUp/signIn/reset/email-verification, `verify`, `reset`, `validatePasswordRequirements`
- https://labs.convex.dev/auth/authz/nextjs — middleware, `convexAuthNextjsToken`, `fetchQuery/fetchMutation`, `cookieConfig`, правило про побочные эффекты на GET
- npm registry (`npm view`): версии next, @convex-dev/auth (2.0.0 2026-11-12, 2.1.0 2026-11-19, peer-зависимости 0.0.90/0.0.98/2.0.0), convex, convex-helpers, tailwindcss, shadcn, rate-limiter, convex-test, vitest

### Secondary (MEDIUM confidence)
- Содержимое пакета `@convex-dev/auth@2.1.0` (npm pack): переписанная архитектура на компонентах, другие exports
- Общие руководства по Next.js 16 `middleware` → `proxy`

### Tertiary (LOW confidence)
- Поведение `convex-helpers` `customMutation` для возврата значений отказа, `otpauth` API, `convex-test` + `withIdentity` формат subject (все `[ASSUMED]`, проверить прототипом)

## Metadata

**Confidence breakdown:**
- Standard stack: MEDIUM — основные версии подтверждены `npm view`, совместимость Next 16 + auth 0.0.90 не подтверждена, otpauth/qrcode.react не проверены slopcheck
- Architecture: HIGH для идеи «2FA по authSessionId + wrapper + возврат отказов значением» (опирается на прочитанный код), MEDIUM для деталей `convex-helpers`
- Pitfalls: HIGH для слияния аккаунтов, конфликта id `password`, отката аудита; MEDIUM для остальных

**Research date:** 2026-11-23
**Valid until:** 2026-12-07 (быстро меняющаяся область: `@convex-dev/auth` 2.x вышел 11 дней назад, Next 16.x)
