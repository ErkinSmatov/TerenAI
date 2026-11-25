# Phase 81: Подключение пациента: телефон и код - Research

**Researched:** 2026-11-26
**Domain:** Convex (backend CalYo) + Twilio Verify (WhatsApp) + Convex Auth (вход по телефону) + Next.js кабинет врача (TerenDesk)
**Confidence:** MEDIUM-HIGH (код репозитория прочитан напрямую; детали Twilio Verify подтверждены частично, см. Assumptions Log)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Скоуп фазы 81 — подключение по номеру телефона (путь А) и по коду пациента из приложения (путь Б). Ссылки, QR, печатная карточка, Install Referrer, iOS-код в онбординге, многоразовые приглашения и лимиты активаций в фазу НЕ входят (см. Deferred).
- **D-02:** Причина переделки: порог входа прежнего сценария для пациента слишком высокий, а он требовал новой нативной сборки приложения (Universal/App Links, Install Referrer). Новый сценарий почти не меняет приложение: вход по телефону через WhatsApp (`whatsapp-otp`) и подтверждение наблюдения (Фаза 78) уже есть.
- **D-03:** Врач вводит номер пациента в TerenDesk. Код уходит на WhatsApp пациента через существующую интеграцию Twilio Verify (`convex/WhatsAppOTP.ts`, переменные `TWILIO_*`). Пациент диктует код врачу, врач вводит его в TerenDesk.
- **D-04:** Код подтверждает только владение номером (верный ли номер). Это не согласие на наблюдение: согласие даётся отдельно в приложении (LINK-01, LINK-02).
- **D-05:** Лимит: **20 новых номеров в сутки на одного врача**. Дополнительно нужны лимит на один номер и лимит попыток ввода кода (конкретные числа выбирает планировщик, ориентир: 3 отправки в час на номер). Глобальный лимит `otpSendGlobal` уже существует. Цель: защита от спама на чужие номера и расходов Twilio.
- **D-06:** Если по номеру уже есть пациент в приложении (вход по телефону), после подтверждения кодом сразу создаётся связь `pending` и уходит push (механика Фазы 78: bottom-sheet, бейдж, push).
- **D-07:** Если пациента нет, создаётся «ожидающее подключение по номеру» со сроком **30 дней**. При первом входе пациента по этому номеру оно превращается в обычную связь `pending`, и пациент видит запрос после онбординга. Дальше действует правило Фазы 78: 14 дней на ответ считаются с момента появления запроса перед пациентом.
- **D-08:** Номер телефона, введённый врачом, **удаляется при активации или по истечению срока** подключения. После этого остаётся только связь без номера. Минимум персональных данных у врача.
- **D-09:** Врач вводит в TerenDesk 5-значный код пациента (`generateCode`/`redeemCode`, Фаза 78). Связь создаётся `pending`, наблюдатель — врач. Rate-limit и защита от подбора как в Фазе 78 (T-78-19). Если вызов идёт от web-врача, действует та же проверка статуса и шлюз.
- **D-10:** Раздел «Пациенты» с кнопкой «Подключить». Мастер с двумя вариантами: «По номеру телефона» и «По коду из приложения». Список пациентов добавляет Фаза 82 в этот же раздел.
- **D-11:** В разделе фазы 81 врач видит список неподтверждённых подключений: номер **с маской** (например `+7 *** ***-45-67`), статус («ждёт установки», «ждёт подтверждения пациентом»), срок. Действия: «Отменить» (`cancelRequest`, Фаза 78), при истечении создать заново. Полный номер в кабинете не показывается.
- **D-12:** Функции фазы — только для verified-врача через единый шлюз (`verifiedDoctorMutation`/`doctorQuery`, Фаза 80). В `auditEvents` пишутся события (код отправлен, номер подтверждён, подключение создано/отменено), но **без номера телефона и без кодов** (как в Фазе 80).
- **D-13:** В приложении нужно: сопоставление ожидающего подключения с пациентом при входе по номеру, показ запроса с пометкой «Врач · Клиника» (LINK-05, только для verified-врача), тексты «врач предлагает наблюдать» вместо «наблюдатель запрашивает».
- **D-14:** Прежнее решение D-18 Фазы 80 (домен `terenai-desk.kz`) устарело: сайт на `desk.terenai.kz` (решение 2026-11-25). Ссылок-приглашений в этой фазе нет, домен нужен только для самого кабинета.

### Claude's Discretion
- Как проверять код по WhatsApp-подтверждению от лица врача: код проверяется на сервере (Twilio Verify check), при этом **не создаётся пользователь, сессия или вход пациента**; провайдер Convex Auth `whatsapp-otp` для этой проверки не использовать.
- Нормализация номера (E.164), страна по умолчанию (ориентир: +7, Казахстан, с возможностью выбрать другую), валидация.
- Как хранить подтверждённый номер до активации (ориентир: нормализованный номер для сопоставления при входе; маска для показа врачу; удаление по D-08) и как матчить при входе пациента (в том числе по номеру из Telegram-входа `telegram-otp`, если он тоже даёт подтверждённый номер).
- Конкретные лимиты (число попыток, окна), UI мастера и тексты.
- Что показывать врачу при ошибках (неверный код, истёкший код, номер не подтверждён); для кода из приложения — нейтральные ответы, как в Фазе 78.

### Deferred Ideas (OUT OF SCOPE)
- Приглашения по ссылке и QR, печатная карточка, Universal/App Links на `desk.terenai.kz`, Android Install Referrer, iOS-код в онбординге (исходный скоуп фазы 81) — отдельная фаза, если понадобится.
- Многоразовые приглашения с лимитом активаций, личные одноразовые на 7 дней и метка «для кого» — вместе с приглашениями по ссылке.
- Приглашение врачей в клинику и права внутри клиники (D-12 Фазы 80).
- Подбор кода из 5 цифр в пути Б: рассмотреть увеличение длины кода в приложении, если лимитов Фазы 78 окажется недостаточно.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| INVITE-01 | Врач подтверждает номер WhatsApp-кодом, который пациент диктует врачу (20 новых номеров/сутки на врача) | Раздел «Подтверждение номера» (схема A/B), лимитеры, `phoneConnections`, внутренний action отправки |
| INVITE-02 | Номер известен как пациент: `pending` + push; иначе ожидающее подключение 30 дней, превращается в `pending` при первом входе | Раздел «Сопоставление номера»: поиск пациента, хук в `createOrUpdateUser`, `claimByPhone` |
| INVITE-03 | Подключение по коду пациента (код фазы 78), результат `pending` | Рефакторинг ядра `redeemCode` в общий `requestObservation`, обёртка `verifiedDoctorMutation` |
| INVITE-04 | Список неподтверждённых (маска, статус, срок), отмена; номер удаляется при активации/истечении | Жизненный цикл строки, cron, хуки в `respondToRequest`/`expirePendingLinks`, список `doctorQuery` |
| INVITE-05 | Без подтверждения пациента доступа нет; ввод кода ограничен rate-limit | Только `pending` создаётся (автомат `linkStatus`), лимитеры попыток, тесты безопасности |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- Отвечать пользователю и писать артефакты на русском языке (`/Users/smatov/GitLab/CalYo/CLAUDE.md`).
- Из памяти проекта: все исправления идут через GSD; `.planning/codebase` устарел; `tsc` и `eslint` на момент 2026-11-04 чистые (после фазы нужно оставить чистыми).
- Статические проверки репозитория обязательны: `npm run check:doctorGate`, `npm run check:doctorApi`, `node scripts/checks/observerGate.check.mjs` (см. «Pitfalls»).

## Summary

Фаза почти целиком строится на существующих кирпичах: автомат `linkStatus`, `observerLinks`, шлюз врача `convex/doctor/gateway.ts`, rate-limiter, Twilio Verify через `fetch`. Новое: таблица `phoneConnections` (ожидающие подключения по номеру), три-четыре функции врача в `convex/doctor/connect/**`, один внутренний action отправки WhatsApp-кода, хук сопоставления при входе пациента по телефону, cron очистки/истечения и раздел «Пациенты» в TerenDesk.

Две архитектурные находки определяют план. Первая: шлюз врача состоит только из `query`/`mutation` билдеров (правило R1 запрещает `action` вне `gateway.ts`), а запрос к Twilio возможен только из action. Поэтому отправка идёт «мутация (шлюз, лимиты, аудит) -> `ctx.scheduler.runAfter` -> `internalAction`», а проверку введённого врачом кода надёжнее и проще делать **локально в мутации** (хеш кода хранится в `phoneConnections`, отправка с `CustomCode` уже работает в проде), а не вторым вызовом Twilio VerificationCheck. Это отклонение от формулировки «Twilio Verify check» из Discretion CONTEXT.md, оно не нарушает ни одно из locked-решений (пользователь/сессия не создаются, `whatsapp-otp` провайдер не используется), но его надо явно подтвердить (Assumption A1/Risk R-1). Вторая: `createOrUpdateUser` в Convex Auth вызывается дважды за вход (при отправке кода, `type: "phone"`, пользователь создаётся НЕОТВЕРЖДЁННЫМ; и при проверке кода, `type: "verification"`, `profile.phoneVerified = true`), поэтому хук сопоставления вешается только на ветку `verification` и только планирует `internalMutation` (сбой сопоставления не должен ломать вход).

Третья находка (не упомянута в CONTEXT): у web-врача `users`-строка пустая (Фаза 80 D-02: без email, имени), поэтому `resolveObserverSummary` сейчас покажет пациенту «Гость». Нужен патч: для verified web-врача отдавать `doctors.fullName` как `displayName`. Без этого LINK-05/D-13 («Врач · Клиника») в запросе будет без имени врача.

**Primary recommendation:** Реализовать путь А как «мутация-шлюз + scheduler -> internalAction (Twilio, CustomCode) + локальная проверка хеша в мутации», путь Б как обёртку над вынесенным из `redeemCode` общим ядром `requestObservation`; сопоставление при входе — через `scheduler.runAfter(0, internal.connect.claimByPhone)` из `createOrUpdateUser` (ветка `verification`); номера хранить в `phoneConnections` с удалением полного номера при конвертации в `observerLinks`, а маски — до активации/истечения.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Ввод и валидация номера/кода, UX мастера | Frontend Server (Next Server Actions) | Browser (форма, `CodeInput`) | Server Action = единственное место вызова Convex с токеном из httpOnly cookie; zod до вызова |
| Нормализация E.164 | API / Backend (Convex, авторитет) | Frontend Server (предвалидация) | Клиенту доверять нельзя; общий чистый модуль `lib/auth/*` в CalYo |
| Гейт verified-врача, аудит, лимиты | API / Backend (`convex/doctor/gateway.ts`) | — | Единый шлюз Фазы 80, актор только из сессии |
| Отправка WhatsApp-кода | API / Backend (internalAction -> Twilio) | — | `fetch` возможен только в action; секреты `TWILIO_*` в окружении Convex |
| Проверка кода | API / Backend (мутация, локальный хеш) | — | Атомарно со счётчиком попыток, не откатывается (T-78-19) |
| Сопоставление номера с пациентом при входе | API / Backend (Convex Auth callback + internalMutation) | — | Единственная точка, где подтверждён номер пациента |
| Создание связи `pending`, push | API / Backend (общее ядро `requestObservation`) | — | Один источник правил переходов (`linkStatus`) |
| Показ запроса пациенту (имя врача, клиника, тексты) | API / Backend (`resolveObserverSummary`) | Мобильный клиент (Expo; рендер) | LINK-05: решение «Врач · Клиника» только на сервере |
| Хранение номеров, истечение, очистка | Database / Storage + cron | — | Сроки 30 дней, удаление по D-08 |
| Список неподтверждённых подключений | API / Backend (`doctorQuery`) | Frontend Server (RSC) | Только свои строки врача; маска считается на сервере |

## Standard Stack

### Core (всё уже есть в репозитории, новых пакетов не требуется)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| convex | см. `package.json` CalYo (TerenDesk `~1.27.3`) | Функции, таблицы, scheduler, cron | Базовый стек проекта [VERIFIED: репозиторий] |
| @convex-dev/auth | 0.0.90 | Phone-провайдеры `whatsapp-otp`/`telegram-otp`, callbacks | Уже в проекте; поведение сверено по `node_modules/@convex-dev/auth/dist/server/implementation/*.js` [VERIFIED: чтение исходников] |
| @convex-dev/rate-limiter | уже в проекте (`convex/rateLimit.ts`) | Лимиты 20/сутки на врача, на номер, на попытки | Паттерн Фаз 78/80 [VERIFIED: репозиторий] |
| convex-helpers (`customCtx`/`customMutation`) | уже в проекте | Билдеры шлюза врача | Используется `gateway.ts` [VERIFIED: репозиторий] |
| zod | `^4.6.7` (TerenDesk) | Валидация в Server Actions | Паттерн `app/actions/*.ts` [VERIFIED: репозиторий] |
| vitest 5.1.1 + convex-test 0.0.41 + `@convex-dev/rate-limiter/test` | в CalYo | Тесты Convex-функций | `convex/test.setup.ts` `makeTest()` [VERIFIED: репозиторий] |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Локальная проверка хеша кода | Twilio `VerificationCheck` (второй вызов, нужен action) | Twilio сам даёт 5 попыток и 10 минут, но проверка из публичной мутации невозможна: нужен новый билдер `verifiedDoctorAction` в `gateway.ts` (правило R1 сейчас запрещает `action` вне шлюза) или схема «мутация -> scheduled action -> результат в строку -> опрос из UI». Дороже по коду и тестам, код проходит через scheduler args. См. Pattern 1 |
| Нормализация собственным модулем по `PHONE_COUNTRIES` | `libphonenumber-js` | Не нужен: вход пациента ограничен 11 странами СНГ из `lib/auth/phoneCountries.ts`; номер вне списка всё равно нельзя ввести в приложении. Новая зависимость = slopcheck/аудит без выгоды |

**Installation:** новые пакеты не требуются.

**Version verification:** новых пакетов нет, `npm view` не запускался. Версии `@convex-dev/auth` 0.0.90, `convex-test` 0.0.41, `vitest` 5.1.1 взяты из `package.json`/комментариев кода.

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| (нет новых пакетов) | — | — | — | — | — | — |

**Packages removed due to slopcheck [SLOP] verdict:** none (проверка не требовалась: новых зависимостей нет)
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
 ВРАЧ (TerenDesk, Next Server Actions + zod)
   |
   |--(А.1) "Подключить по номеру" --> verifiedDoctorMutation  doctor/connect/startPhone
   |        [шлюз: verified+2FA]      1. normalize E.164 (отказ -> {ok:false,code:invalid_phone})
   |                                  2. лимиты: connectNewNumbers(doctor)/сутки 20 (только для НОВОЙ пары),
   |                                     connectPhoneSend(phone) 3/час, connectGlobal 200/сутки
   |                                  3. upsert phoneConnections (awaiting_code, sendState "sending")
   |                                  4. writeAudit(connect_code_requested) -- без номера
   |                                  5. scheduler.runAfter(0, internalAction sendCode)
   |                                          |
   |                                          v
   |                       internalAction connect/sendCode
   |                          runMutation(issueCode) -> {code plain} (хеш в строке, TTL 10 мин)
   |                          fetch Twilio Verify /Verifications (Channel whatsapp, CustomCode)
   |                          runMutation(markSent|markFailed(OtpErrorCode))
   |
   |--(А.2) врач вводит продиктованный код --> verifiedDoctorMutation doctor/connect/confirmPhone
   |        1. своя строка (doctorUserId == gate.userId)  2. TTL, attempts<5, лимит попыток врача
   |        3. сравнение хеша; неверный -> attempts++ и return (НЕ throw)
   |        4. верный: codeHash удалить, confirmedAt, expiresAt=+30д
   |        5. поиск пациента по номеру (verified phone):
   |             найден  -> requestObservation(doctor, patient) -> link pending + push, phone удалить,
   |                        строка -> awaiting_patient (linkId, phoneMasked)
   |             не найден -> строка -> awaiting_install (phone остаётся до 30 дней)
   |        6. writeAudit(connect_phone_confirmed / connect_link_created)
   |
   |--(Б) "По коду из приложения" --> verifiedDoctorMutation doctor/connect/redeemPatientCode
   |        лимиты observerCodeGlobal/Redeem/Guess (как T-78-19) -> requestObservation -> pending + push
   |
   v
 ПАЦИЕНТ (Expo app)
   вход по телефону whatsapp-otp / telegram-otp
     -> Convex Auth verifyCodeAndSignIn -> callbacks.createOrUpdateUser(type "verification", phoneVerified)
          -> если есть phoneConnections по номеру: scheduler.runAfter(0, claimByPhone)
               -> requestObservation(doctor, patient) (pending, requestedAt=now) ; phone удалить ; awaiting_patient
   онбординг -> блок "Запросы на наблюдение" (getIncomingRequests, имя врача + "Врач · Клиника")
     -> respondToRequest accept/decline -> хук: удалить phoneConnections по linkId (D-08 "активация")

 CRON (hourly): expirePhoneConnections
     awaiting_code старше 1 дня -> удалить; awaiting_install старше 30 дней -> expired, phone удалить;
     awaiting_patient, где link уже не pending -> удалить строку; expired старше 7 дней -> удалить строку
```

### Recommended Project Structure

```
CalYo/
├── convex/
│   ├── tables/phoneConnections.ts        # новая таблица (fields + индексы)
│   ├── schema.ts                         # + phoneConnections
│   ├── tables/auditEvents.ts             # + новые литералы событий (union расширяется безопасно)
│   ├── rateLimit.ts                      # + connectNewNumbers, connectPhoneSend, connectGlobal, connectCodeAttempt
│   ├── doctor/connect/                   # ТОЛЬКО публичные функции врача + internal (правило R2: в каждом файле export default <builder>)
│   │   ├── startPhone.ts                 # verifiedDoctorMutation
│   │   ├── confirmPhone.ts               # verifiedDoctorMutation
│   │   ├── redeemPatientCode.ts          # verifiedDoctorMutation
│   │   ├── cancel.ts                     # verifiedDoctorMutation
│   │   ├── listPending.ts                # doctorQuery
│   │   ├── sendCode.ts                   # internalAction (Twilio)
│   │   └── applySendResult.ts, issueCode.ts   # internalMutation
│   ├── connect/                          # ВНЕ doctor/**: хелперы и cron-функции (R2 их бы не пропустил внутри doctor/)
│   │   ├── claimByPhone.ts               # internalMutation (хук входа пациента)
│   │   ├── expirePhoneConnections.ts     # internalMutation (cron)
│   │   └── utils/ (findPatientsByPhone.ts, cleanup.ts)
│   ├── observers/utils/requestObservation.ts  # ядро, вынесенное из redeemCode
│   └── utils/authUserLinking.ts          # + планирование claimByPhone (или отдельный helper)
├── lib/auth/normalizePhone.ts, phoneMask.ts   # чистые модули (shared), + scripts/checks/*.check.mjs или vitest
└── scripts/checks/                       # обновить observerGate/doctorGate при необходимости
TerenDesk/
├── app/(cabinet)/patients/page.tsx       # RSC: список неподтверждённых
├── app/actions/connect.ts                # Server Actions (zod)
├── components/patients/ConnectWizard.tsx, PendingList.tsx
├── lib/convexApi.ts, lib/convexApi.manifest.json   # + функции doctor/connect/*
└── lib/validation.ts                     # + phoneSchema, patientCodeSchema(5 цифр), connectCodeSchema(6 цифр)
```

### Pattern 1: Проверка WhatsApp-кода от лица врача без пользователя/сессии (вопрос исследования 1)

**Что есть в коде.** `WhatsAppOTP.ts` — это `Phone()` провайдер Convex Auth; внутри он вызывает `fetch https://verify.twilio.com/v2/Services/{VerifyServiceSid}/Verifications` с `To`, `Channel=whatsapp`, `CustomCode=<наш код>` и Basic-авторизацией `TWILIO_ACCOUNT_SID:TWILIO_AUTH_TOKEN`. Проверки кода через Twilio в репозитории НЕТ вообще (grep `VerificationCheck` пуст): код проверяет сам Convex Auth по `sha256(code)` в `authVerificationCodes`. Длина кода WhatsApp — 6 цифр (`getOtpLength("whatsapp-otp")`, шаблон authentication отвергает 4 цифры, Twilio 63005). [VERIFIED: `convex/WhatsAppOTP.ts`, `lib/auth/otpLength.ts`]

**Рекомендация (схема B, основная):**
1. Отправка: внутренний `internalAction` `doctor/connect/sendCode` (internalAction разрешён правилом R2). Код генерирует `internalMutation` (`generateNumericToken(6)` из `convex/utils/otp.ts`), кладёт в строку только `codeHash` и `codeExpiresAt` (10 минут), а открытый код возвращает действию как результат `runMutation` (в отличие от args он не сохраняется в `_scheduled_functions`). Действие делает `fetch` с `CustomCode` (механика уже работает для входа пациентов) и пишет результат через `internalMutation` (`sendState: "sent"` или `"failed"` + `OtpErrorCode` из `classifyTwilioError`).
2. Проверка: `verifiedDoctorMutation` `confirmPhone`: сравнение хеша (SHA-256 от `connectionId + ":" + code`, либо HMAC; на 6 цифр и TTL 10 минут достаточно), `attempts` в строке (макс 5), при неверном коде `attempts++` и **return, не throw** (T-78-19: исключение откатит запись счётчика).
3. Никакого `createVerificationCode`/`signIn`: пользователь, `authAccounts`, сессия не создаются (locked: «не создаётся пользователь, сессия или вход пациента»).

Почему не VerificationCheck: билдеры шлюза дают только query/mutation; Twilio `VerificationCheck` (`POST /v2/Services/{Sid}/VerificationCheck`, поля `To`/`Code`/`VerificationSid`) вызывается из action. Варианты «verifiedDoctorAction» или «мутация -> scheduled action -> опрос результата» добавляют асинхронность на шаге, где врач ждёт мгновенного ответа, и усложняют атомарное списание попыток. [CITED: twilio.com/docs/verify/api/verification-check]

**Что известно о Twilio (для обоих вариантов):**
- Verification живёт 10 минут; после истечения/approve/max attempts SID удаляется и `VerificationCheck` отдаёт 404 [CITED: twilio.com/docs/verify/api/verification-check].
- Не более 5 проверок на verification (ошибка 60202, HTTP 429) и порог отправок 60203 [CITED: twilio.com/docs/api/errors/60202, 60203 (через поиск)]. `classifyTwilioError` уже мапит 60203/429 в `RATE_LIMITED`, 63015/63016/63003/60410 в `CHANNEL_UNREACHABLE`, 60200 с «To» в `INVALID_PHONE`.
- Для `CustomCode` у сервиса должна быть включена опция «Enable Custom Verification Code» (в проде уже включена, раз работает вход) [CITED: twilio.com/docs/verify/api/customization-options]. Twilio «настоятельно рекомендует» отправлять feedback (статус `approved`), это не обязательно; приложение его сейчас не шлёт, повторять не нужно.

**Переиспользуемое:** `classifyTwilioError`, `OtpErrorCode`, `maskPhone` из `convex/utils/otpErrors.ts` (чистый модуль), `logError`, `tryCatch`, `generateNumericToken`, формат тела запроса. Копировать блок `fetch` из `WhatsAppOTP.ts` лучше вынесением в общую функцию `sendTwilioWhatsAppCode(phone, code)` (чтобы тела не расходились), при этом `WhatsAppOTP.ts` оставить с тем же поведением и лимитами `otpSend`/`otpSendGlobal`.

**Лимиты Twilio для проверки в UAT, не в тестах:** при повторной отправке в 10-минутном окне Twilio для Twilio-генерируемых кодов возвращает тот же токен («within that window, a user who requests another code gets the same token», [CITED: twilio.com/docs/verify/api/rate-limits-and-timeouts]); для `CustomCode` поведение при повторе не описано. Страховка: повторная отправка в окне TTL допускается не чаще порога, в UI написано «используйте последнее сообщение», и это проверяется вручную на реальном номере (Open Question 1).

### Pattern 2: Идентификация пациента по телефону и хук сопоставления (вопрос 2)

**Как пациент хранится.** Вход `whatsapp-otp` и `telegram-otp` — оба `Phone()`-провайдеры. `authAccounts`: `provider = "whatsapp-otp"` или `"telegram-otp"`, `providerAccountId = <E.164 как пришёл из app, формат "+7XXXXXXXXXX">` (приложение собирает `toE164(country, digits)`, regex `^\+[1-9]\d{7,14}$`). После успешной проверки кода `authAccounts.phoneVerified = phone`, а `users.phone = phone`, `users.phoneVerificationTime` выставлен (линковка по verified phone объединяет WhatsApp- и Telegram-аккаунты одного номера в одного `users`) [VERIFIED: `convex/utils/authUserLinking.ts`, `.../implementation/mutations/verifyCodeAndSignIn.js`, `createVerificationCode.js`, `users.js`].

**Двойной вызов `createOrUpdateUser` (критично):**
1. При ОТПРАВКЕ кода (`createVerificationCode`) вызывается `upsertUserAndAccount(... {type:"phone", profile:{phone}})`: создаётся `users` с `phone`, но БЕЗ `phoneVerificationTime`, и `authAccounts`. То есть любой, кто запросит код на чужой номер, создаёт неподтверждённого «пользователя с этим номером».
2. При ПРОВЕРКЕ кода вызывается с `type: "verification"` и `profile: {phone, phoneVerified: true}`.

Следствия:
- «Есть ли пациент по номеру» (D-06) нельзя решать по `users.phone` без проверки `phoneVerificationTime !== undefined` (иначе совпадёт «призрак» из шага 1). Надёжный запрос: `authAccounts` `withIndex("providerAndAccountId", provider="whatsapp-otp"|"telegram-otp", providerAccountId=phone)` и условие `phoneVerified !== undefined` (поле `authAccounts.phoneVerified` ставится только при подтверждении); альтернатива/дублёр — `users` по индексу `phone` с фильтром `phoneVerificationTime`. Если найдено несколько различных `userId` (теоретически, если автолинковка отказала) — создавать связь для каждого (макс 2), либо считать «пациент найден» по любому.
- Doctor-пользователи под этот запрос не попадают (у них провайдер `doctor-password`, без phone; Фаза 80 изоляция).
- Исключить `testingConfig.reviewerPhone` (вход ревьюера App Store идёт через `ConvexCredentials "phone-review"` без кода; его нельзя использовать как «подтверждённый» номер пациента) на этапе `startPhone`.

**Точка хука.** `convex/auth.ts` `callbacks.createOrUpdateUser` (кастомный с Фазы 80; дефолтный `afterUserCreatedOrUpdated` не вызывается, это уже обработано созданием `profiles` в этом же колбэке). Ветка: `args.type === "verification"` && `!isDoctorProvider(args.provider.id)` && `args.profile.phoneVerified === true` && `typeof args.profile.phone === "string"`. Действие:
```typescript
// Source: convex/auth.ts (паттерн) + users.js 0.0.90 (args.type/profile)
// после получения userId и создания profiles:
const phone = args.profile.phone;
if (args.type === "verification" && args.profile.phoneVerified && typeof phone === "string") {
  const row = await mctx.db
    .query("phoneConnections")
    .withIndex("byPhone", (q) => q.eq("phone", phone))
    .first();                               // дешёвый индексный ридинг: нет строк -> ничего не планируем
  if (row) {
    await mctx.scheduler.runAfter(0, internal.connect.claimByPhone.default, { userId, phone });
  }
}
```
Почему `scheduler`, а не inline: `createOrUpdateUser` выполняется внутри `auth:store` мутации входа, исключение внутри блокирует вход пациента; запланированная функция выполняется отдельной транзакцией и отменяется вместе с откатом входа. Побочный эффект: ошибка сопоставления не ломает вход, но и не повторяется сама. Поэтому `claimByPhone` обязана быть идемпотентной, а дополнительную страховку даёт cron/повтор при следующем входе (хук срабатывает при КАЖДОМ входе по телефону, не только первом).

**Безопасность хука:** номер подтверждён самим пациентом только что (OTP), значит запрос получает реальный владелец номера; поддельное сопоставление невозможно через ввод номера врачом.

### Pattern 3: Переиспользование механики Фазы 78 (вопрос 3)

**Что переиспользовать:** `resolveTransition` (`request`/`cancel`/`expire`), `pickEffectiveLink`, `loadPairLinks`/`patchPairLinks`, `PENDING_EXPIRY_MS` (14 дней), `MAX_PENDING_PER_PATIENT = 20`, `shouldNotifyRequest` (дедуп push 24 ч), `isQuietHours`, `pickLatestTokenRows`, `PUSH_CATALOG`.

**Что менять:**
1. **Вынести ядро из `redeemCode.ts`** в `convex/observers/utils/requestObservation.ts`: `requestObservation(ctx, {observerId, patientId, now})` возвращает `{kind: "created"|"existing", linkId, status} | {kind: "cooldown"|"forbidden"|"cap"}`; внутри — расчёт `effective`, истечения pending, `resolveTransition("request")`, потолок 20 pending на пациента, insert/patch, `notifyPatient`. `redeemCode` оставляет: проверку формата, три лимитера, поиск профиля по коду, `failureCharged`-обёртки, legacy-ветки. Путь Б и `claimByPhone`/`confirmPhone` вызывают то же ядро. **Риск:** `scripts/checks/observerGate.check.mjs` проверяет в тексте `redeemCode.ts` позицию `rateLimiter.limit`, отсутствие `throw new Error(` после неё и отсутствие `failure(` после лимитов; после рефакторинга обновить проверку (например, добавить аналогичные assert для новых файлов), не ослабляя. Тестов на `redeemCode` в репозитории нет (только `doctor/`, `admin/`, `utils/`), поэтому **Wave 0: характеризационные convex-test тесты `redeemCode` ДО рефакторинга**.
2. **Push для врача:** `notifyPatient` сейчас всегда шлёт `PUSH_CATALOG["OBS-01"]` («Кто-то хочет наблюдать за вашими данными»). Для D-13 добавить `"OBS-02"` («Врач предлагает наблюдать», текст «Врач просит разрешения наблюдать за вашими данными. Откройте приложение, чтобы ответить»), тип `PushId` расширить; `notifyPatient` выбирает ключ по `resolveDoctorBadge` наблюдателя (verified врач -> OBS-02). `NotificationsProvider.tsx:140` содержит белый список целей push: `OBS-02` использует тот же `url` `/app/(tabs)/maps`, проверить, что белый список по `url`, а не по id. Класс push остаётся `A`.
3. **Показ запроса:** `resolveObserverSummary` (`convex/observers/utils/observerSummary.ts`) берёт `displayName` из `users.name/email/phone`. У web-врача `users` пуст (Фаза 80 D-02) -> «Гость». Патч: если найдена строка `doctors` со `status === "verified"` и непустым `fullName`, использовать `fullName` как `displayName` (а `doctor.clinic` уже заполняется `verifyDoctor` из `clinics.name`). Это затрагивает также `getMyObservers`; существующих врачей Фаз 78–79 (origin undefined, `users` приложения с именем) не ломает, если `fullName` применяется как fallback только когда `observer.name` пуст. Тексты UI «наблюдатель запрашивает» -> «врач предлагает наблюдать» живут в `components/observer/ObservationRequestSheet.tsx` (заголовок «Запросы на наблюдение»), `maps.tsx`, `HomeHeader.tsx`: при `request.doctor !== null` менять текст.
4. **Врач как наблюдатель:** ограничений нет. `redeemCode` использует `getAuthUserId(ctx)`, а web-врач — обычный `users` с сессией; технически он может вызвать публичные `redeemCode`/`cancelRequest`, минуя шлюз и аудит. Это не регрессия Фазы 80, но для D-09 («та же проверка статуса и шлюз») путь Б обязан идти через `verifiedDoctorMutation`. Риск: публичные мутации приложения остаются доступны врачу напрямую (без проверки `verified`); решение вне скоупа, но зафиксировать в Threat Model как принятое (Risk R-4).
5. **Сроки pending 14 дней vs 30 дней ожидания.** Это РАЗНЫЕ сущности: `phoneConnections` (до конвертации, 30 дней от `confirmedAt`) не является `observerLinks`, cron `expirePendingLinks` его не трогает (индекс `byStatusAndRequestedAt` только по ссылкам). После конвертации `requestedAt = now конвертации`, так что 14 дней идут от появления запроса перед пациентом (D-07 выполняется автоматически, `redeemCode`-логика уже ставит `requestedAt: now`). Итого максимум жизни: 30 + 14 дней. Для D-06 (пациент найден сразу) ждёт только 14 дней.
6. **Cooldown/дубликаты при конвертации:** `resolveTransition` вернёт `cooldown` (declined < 24 ч), `noop` (уже `pending`/`active`). В `claimByPhone`/`confirmPhone` это нейтральные исходы: строку `phoneConnections` закрыть (удалить phone), врачу показывать «Подключение недоступно, попробуйте позже» либо статус по существующей связи (active -> строки нет в списке неподтверждённых).

### Pattern 4: Rate limiting (вопрос 4)

В `convex/rateLimit.ts` добавить (отдельные имена, чтобы не делить бюджет с входом пациентов):

| Имя | Ключ | Окно | Назначение |
|-----|------|------|-----------|
| `connectNewNumbers` | `doctorUserId` | 20 / сутки, fixed window | D-05: новые номера на врача. Списывать ТОЛЬКО при первой отправке для пары (врач, номер); повторная отправка того же номера списывает лишь `connectPhoneSend` |
| `connectPhoneSend` | нормализованный номер | 3 / час | отправки на один номер (ориентир D-05). Отдельно от `otpSend` (5/ч): иначе врач съест пациенту бюджет входа |
| `connectGlobal` | без key | 200 / сутки | потолок Twilio-расходов фазы; НЕ тратит `otpSendGlobal`, чтобы врачи не могли вызвать `SERVICE_UNAVAILABLE` на входе пациентов (отклонение от подсказки D-05; Risk R-2) |
| `connectCodeAttempt` | `doctorUserId` | 30 / час | ввод кодов (пути А.2), поверх `attempts <= 5` в строке |

Для пути Б использовать существующие `observerCodeGlobal`, `observerCodeRedeem` (ключ `gate.userId`), `observerCodeGuess` (ключ `${userId}:${code}`) без изменений. Врачебный трафик потребляет общий `observerCodeGlobal` (300/ч), поэтому врач-перебор теоретически может исчерпать глобальный бюджет приложения (DoS на ввод кода пациентами); принять либо завести `connectCodeGlobal` (Open Question 3).

**Критичный паттерн T-78-19:** `rateLimiter.limit(...)` без `throws`, результат `ok` проверять вручную; ВСЕ проверки после списания возвращают `{ok:false, code}` вместо `throw`. В шлюзе отказ шлюза уже возвращается без throw. Порядок: форма/нормализация (ничего не списывается) -> `connectGlobal` -> `connectPhoneSend` -> `connectNewNumbers` (для новой пары) -> запись/аудит -> scheduler. При отказе лимита возвращать нейтральный `{ok:false, code:"rate_limited"}`.

### Pattern 5: Хранение номеров и приватность (вопрос 5)

Таблица `phoneConnections` (поля): `doctorUserId: v.id("users")`, `phone: v.optional(v.string())` (E.164; удаляется при конвертации в связь), `phoneMasked: v.string()`, `status: "awaiting_code" | "awaiting_install" | "awaiting_patient" | "expired"`, `sendState: "sending"|"sent"|"failed"`, `sendError: v.optional(v.string())` (`OtpErrorCode`), `codeHash: v.optional(v.string())`, `codeExpiresAt: v.optional(v.number())`, `attempts: v.number()`, `createdAt`, `confirmedAt: optional`, `expiresAt: v.number()`, `linkId: v.optional(v.id("observerLinks"))`. Индексы: `byDoctorUserId`, `byDoctorUserIdAndPhone`, `byPhone`, `byLinkId`, `byStatusAndExpiresAt`.

Жизненный цикл и интерпретация D-08 (требует подтверждения, Assumption A3): D-08 говорит «удаляется при активации или по истечении», а D-11 просит показывать маску у статуса «ждёт подтверждения пациентом». Совместимая трактовка: **полный номер и `codeHash` удаляются как только он стал не нужен** (при конвертации в `observerLinks` либо по истечению 30 дней / 1 суток для неподтверждённого кода), **маска живёт до активации/отклонения/истечения/отмены связи**, после чего удаляется вся строка. Это строже D-08 по полному номеру и сохраняет D-11.

Матчинг: только по `phone` в E.164 (индекс). Маска считается на сервере при создании из E.164: `+{dial} *** ***-{ab}-{cd}` (пример D-11: `+7 *** ***-45-67`), для стран с другой группировкой использовать общий вид с последними 4 цифрами. Существующая `maskPhone` в `observerSummary.ts` даёт другой формат (`+7***1234`), для кабинета врача сделать новую чистую функцию в `lib/auth/phoneMask.ts` (тестируемую без Convex). Определять код страны через `PHONE_COUNTRIES` (наибольший совпавший `dialCode`).

Нормализация: чистый модуль `lib/auth/normalizePhone.ts` (shared, доступен Convex через алиас `@/lib/...`, как `linkStatus`): убрать пробелы/скобки/дефисы; ведущий `8` + 11 цифр -> `+7`; ввод без `+` с выбранной страной -> `+{dial}{digits}`; проверить regex `^\+[1-9]\d{7,14}$` и что префикс в `PHONE_COUNTRIES` с нужной длиной национальной части. Отклонять номера вне 11 стран (пациент не сможет войти по ним в приложении). Страна по умолчанию: KZ (+7). Тот же модуль должен вызывать и сервер (авторитет), и Server Action (предвалидация).

Аудит (D-12): добавить литералы в `auditEventValidator` (union расширяется без миграции): `connect_code_requested`, `connect_phone_confirmed`, `connect_link_created`, `connect_cancelled`; `meta` — только `code`/`fn` (строго заданный объект, поля для номера нет). `targetUserId` — только когда пациент известен (id, не данные). Системное событие сопоставления при входе (`connect_matched`) без `actorUserId` либо с `actorUserId` врача. `logError`/`maskPhone` в логах: номер только маскированный; `console.log` запрещён (R8).

### Pattern 6: TerenDesk (вопрос 6)

- **Каркас:** `app/(cabinet)/layout.tsx` уже проверяет стадию и профиль; страница `app/(cabinet)/patients/page.tsx` — RSC, `callQuery(api.doctor.listPendingConnections, {})`. Для не-verified врача сразу `PendingScreen` (как `app/(cabinet)/page.tsx`); а `VerifiedEmpty` («Приглашения станут доступны в одном из ближайших обновлений») обновить: теперь это «Пациентов пока нет» + кнопка «Подключить». Навигация: в `CabinetHeader` добавить ссылку «Пациенты» (шапка сейчас без навигации; админская навигация `components/admin/AdminNav.tsx` — образец).
- **Server Actions:** новый `app/actions/connect.ts` (`"use server"`), по образцу `actions/admin.ts` (`toOutcome`, `routeForStage` на `unauthenticated|2fa_required|session_expired`) и `actions/totp.ts`: zod-схема до вызова (`phoneSchema`: строка 7–20 символов + выбранная страна; `patientCodeSchema = /^\d{5}$/`; `connectCodeSchema = /^\d{6}$/` рядом с `totpCodeSchema` в `lib/validation.ts`); `callMutation(api.doctor.<fn>, args)`; маппинг кодов в русские тексты (`invalid_phone`, `rate_limited`, `send_failed` + причины `CHANNEL_UNREACHABLE` («У этого номера нет WhatsApp»), `invalid_code`, `code_expired`, `too_many_attempts`, `not_found` нейтрально для кода из приложения). После успеха `revalidatePath("/patients")`.
- **Асинхронная отправка:** мутация `startPhone` отвечает сразу `{ok:true, connectionId, sendState:"sending"}`; мастер на шаге ввода кода раз в 1–2 с опрашивает Server Action `getConnectionState(connectionId)` (-> `doctorQuery getConnection`) до `sent|failed`. (В проекте есть `ConvexClientProvider`, но реактивные подписки с cookie-токеном не использованы; опрос Server Action проще и согласован с остальными вызовами.)
- **Контракт:** `lib/convexApi.ts` — добавить `makeFunctionReference` и типы результатов; `lib/convexApi.manifest.json` — добавить каждую ПУБЛИЧНУЮ функцию (`doctor/connect/startPhone:default`, `confirmPhone`, `redeemPatientCode`, `cancel`, `listPending`, `getConnection`). `npm run check:doctorApi` (`scripts/checks/doctorApiContract.check.mjs`) сверяет manifest с файлами `convex/doctor/**` и `convex/admin/**`, у которых `export default <публичный билдер>(`; internal-функции (`sendCode`, `issueCode`, `applySendResult`) в манифест НЕ входят. Тесты контракта: `TerenDesk/lib/convexApi.test.ts` (расширить).
- **Компоненты для переиспользования:** `components/auth/CodeInput.tsx` (длина 6 уже поддерживается), `components/ui/{dialog,select,input,button,table,badge,alert,sonner}`, `SubmitButton`, `FieldError`, `FormError`, `StatusBadge`. Мастер как `Dialog` с шагами (по образцу `StepIndicator`).

### Anti-Patterns to Avoid

- **Использовать `signIn("whatsapp-otp")`/`createVerificationCode` для проверки врача:** создаёт `users`/`authAccounts` пациента и нарушает locked-решение. Использовать собственную строку `phoneConnections`.
- **`throw` после списания лимитов или записи счётчика `attempts`:** откатывает запись (T-78-19). Возвращать `{ok:false,code}`.
- **Класть открытый код в args `scheduler.runAfter`/в строку:** сохраняется в БД. Генерировать в `internalMutation` и передавать как возвращаемое значение.
- **Принимать `doctorUserId`/`observerId`/`userId` аргументом:** правило R3. Актор — `ctx.gate.userId`; для операций над строкой принимать только `connectionId: v.id("phoneConnections")` и проверять `row.doctorUserId === ctx.gate.userId` (BOLA).
- **Упоминать литерал `auditEvents`/`accessLogs` в файлах `doctor/**`, где есть `ctx.db.patch/delete/replace`:** правило R6 запретит файл. Писать аудит только через `writeAudit` из шлюза и не называть таблицу в коде/строках.
- **Хелперы внутри `convex/doctor/**` без `export default <builder>`:** правило R2. Хелперы класть в `convex/connect/utils/` и `convex/observers/utils/`.
- **Файлы тестов в `convex/doctor/**` с одной точкой в имени** считаются деплоимыми: тесты называть `*.test.ts` (две точки), как существующие.
- **Сопоставлять по `users.phone` без `phoneVerificationTime`:** подхватит неподтверждённого «призрака» (создаётся при отправке кода).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Автомат статусов связи | Свои if-ы на `pending/expired` | `resolveTransition`, `pickEffectiveLink`, `isPendingExpired` (`lib/observers/linkStatus.ts`) | Единственный источник правил; cooldown 24 ч, дубликаты строк |
| Создание связи и push | Свой insert в `observerLinks` | Вынесенный `requestObservation` + `notifyPatient` | Потолок 20, дедуп push 24 ч, тихие часы, WR-07 |
| Rate limiting | Счётчики в таблицах | `@convex-dev/rate-limiter` (`convex/rateLimit.ts`) | Единый паттерн; тест-регистрация `makeTest()` |
| Классификация ошибок Twilio | Новый разбор кодов | `classifyTwilioError`/`OtpErrorCode` (`convex/utils/otpErrors.ts`) | Уже покрывает 63015/60203/60200/60242 |
| Шлюз врача, аудит | Своя проверка 2FA/статуса | `verifiedDoctorMutation`, `doctorQuery`, `writeAudit` | Единый шлюз Фазы 80, статические проверки R1–R8 |
| Генерация цифрового кода | `Math.random` | `generateNumericToken` (`convex/utils/otp.ts`) | Криптостойкая генерация, используется входом |
| Список стран и формат телефона | Новая таблица стран/`libphonenumber` | `lib/auth/phoneCountries.ts` | Те же 11 стран, что допускает вход пациента |
| Cron и пачки | Своя очередь | `crons.interval` + паттерн `expirePendingLinks` (take(200) + self-reschedule) | Уже отлажено |

**Key insight:** вся новая логика — «склейка» существующих проверенных частей; самый опасный раздел — места, где изменение невидимо ломает контракт Фазы 78 (`redeemCode`, push, `resolveObserverSummary`), поэтому сначала характеризационные тесты.

## Runtime State Inventory

Фаза не переименовывает и не мигрирует существующие данные; секция нужна только в части добавляемого состояния.

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | Новая таблица `phoneConnections` (PII: E.164 до конвертации). Существующие `observerLinks` не меняются (схема не получает новых полей; опционально поле `source` не нужно) | Миграция не нужна; новая таблица optional-поля не затрагивают клиентов |
| Live service config | Twilio Verify service: включённый «Custom Verification Code» и WhatsApp-шаблон authentication (6 цифр) уже используются входом | Проверить вручную в UAT, что отправка из doctor-flow проходит тем же сервисом |
| OS-registered state | None — проверено: вне Convex ничего не регистрируется | — |
| Secrets/env vars | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` уже используются `WhatsAppOTP.ts` (имена не меняются); новых секретов не требуется (опциональный HMAC-секрет для `codeHash` не нужен при хеше с `connectionId`) | none; убедиться, что переменные заданы на dev- и prod-деплойментах Convex |
| Build artifacts | Генерируемые типы `convex/_generated` пересоздаются `npx convex dev` после новых файлов; в TerenDesk типы ручные (`lib/convexApi.ts`) | Обновить вручную + `check:doctorApi` |

## Common Pitfalls

### Pitfall 1: Откат лимитов и счётчиков из-за исключения
**What goes wrong:** врач перебирает коды, а счётчик не растёт.
**Why it happens:** Convex откатывает все записи мутации при throw (T-78-19, `redeemCode`).
**How to avoid:** после первого `rateLimiter.limit`/записи `attempts` — ни одного `throw`; возвращать `{ok:false, code}`; статические проверки по образцу `observerGate.check.mjs` для новых файлов.
**Warning signs:** тест «6 неверных кодов подряд -> locked» падает.

### Pitfall 2: Призрачный пользователь по неподтверждённому телефону
**What goes wrong:** `startPhone`/`confirmPhone` «находит пациента» по `users.phone`, созданному при чужой отправке кода; связь создаётся на аккаунт, в который никто не входил.
**How to avoid:** критерий «подтверждён» = `authAccounts.phoneVerified` (или `users.phoneVerificationTime`); тест с неподтверждённым `users`.

### Pitfall 3: Хук ломает вход пациента
**What goes wrong:** исключение в `createOrUpdateUser` блокирует вход.
**How to avoid:** только индексное чтение + `scheduler.runAfter`; тяжёлая работа в `claimByPhone`; не бросать, логировать `logError`.

### Pitfall 4: Статические проверки блокируют структуру
**What goes wrong:** `check:doctorGate` падает (R2: файл в `doctor/**` без `export default <builder>`; R3: аргумент `userId: v.`; R6: упоминание таблицы журнала + `ctx.db.patch`), `observerGate.check` падает после рефакторинга `redeemCode`.
**How to avoid:** структура из «Recommended Project Structure»; запускать оба скрипта после каждой задачи.

### Pitfall 5: Имя врача «Гость» в запросе пациента
**What goes wrong:** `resolveObserverSummary` берёт имя из `users` (пусто у web-врача).
**How to avoid:** патч `displayName` из `doctors.fullName` для verified; тест в Wave 0.

### Pitfall 6: Расхождение форматов номера
**What goes wrong:** врач вводит `8 700 ...`, а `authAccounts.providerAccountId` — `+7700...`; сопоставление не срабатывает.
**How to avoid:** единая `normalizePhone` на сервере; тест на эквивалентность форматам `toE164` приложения (`+7` + 10 цифр); номера вне 11 стран отклонять.

### Pitfall 7: Повторная отправка и код Twilio
**What goes wrong:** повторная отправка в 10-минутном окне может доставить прежний код, а в БД лежит хеш нового.
**How to avoid:** лимит 3/час, при новой отправке старый хеш заменяется, UI «последнее сообщение»; проверить на реальном Twilio (Open Question 1). Альтернативный запасной вариант: переиспользовать прежний код в пределах TTL (хранить не хеш, а зашифрованный код) — только если UAT покажет проблему.

### Pitfall 8: Пациент без WhatsApp
**What goes wrong:** Twilio `63015/63016` -> `CHANNEL_UNREACHABLE`; путь А рассчитан только на WhatsApp (вход пациента допускает и Telegram, но Telegram-проверка кода для врача вне скоупа).
**How to avoid:** понятное сообщение врачу «У этого номера нет WhatsApp. Подключите пациента по коду из приложения»; лимит списан (это нормально).

### Pitfall 9: Двойное хранение статуса связи
**What goes wrong:** строка `phoneConnections` и `observerLinks` расходятся (пациент принял/отклонил/истёк, строка осталась).
**How to avoid:** хуки очистки в `respondToRequest`, `cancel`, `expirePendingLinks` + cron-страховка «строки `awaiting_patient` с несуществующей/не-pending связью»; список в UI строит статус из связи (джойн по `linkId`), а не из копии.

## Code Examples

### Шлюзовая мутация подтверждения номера (скелет)
```typescript
// Source: паттерн convex/admin/verifyDoctor.ts + convex/doctor/auth/verifyTotp.ts
import { v } from "convex/values";
import { verifiedDoctorMutation, writeAudit } from "../gateway";

export default verifiedDoctorMutation({
  name: "doctor/connect/confirmPhone",
  args: { connectionId: v.id("phoneConnections"), code: v.string() },   // актор НЕ в args (R3)
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.connectionId);
    if (row === null || row.doctorUserId !== ctx.gate.userId) {
      return { ok: false as const, code: "not_found" as const };         // BOLA: чужая строка = not_found
    }
    // ... TTL, attempts < 5 (patch attempts и return, без throw), лимит connectCodeAttempt,
    // сравнение хеша, поиск пациента, requestObservation, writeAudit без номера/кода
    return { ok: true as const /* status: "awaiting_patient" | "awaiting_install" */ };
  },
});
```

### Отправка в Twilio из internalAction (код не персистится)
```typescript
// Source: тело запроса из convex/WhatsAppOTP.ts (проверено в проде)
export default internalAction({
  args: { connectionId: v.id("phoneConnections") },
  handler: async (ctx, { connectionId }) => {
    const issued = await ctx.runMutation(internal.doctor.connect.issueCode.default, { connectionId });
    if (issued === null) return;                    // строка удалена/не в нужном статусе
    // fetch(.../Verifications, body: To=issued.phone, Channel=whatsapp, CustomCode=issued.code)
    // ошибка -> classifyTwilioError(...) -> runMutation(applySendResult, {sendState:"failed", sendError})
    // логи только через maskPhone(issued.phone), без кода
  },
});
```

### Тест с заглушкой fetch и расписанием
```typescript
// Source: паттерн convex/doctor/gateway.test.ts + convex-test (finishAllScheduledFunctions)
import { vi } from "vitest";
vi.useFakeTimers();
vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 201 })));
// await asSession(t, doc.userId, doc.sessionId).mutation(api.doctor.connect.startPhone.default, {...});
// await t.finishAllScheduledFunctions(vi.runAllTimers);
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Приглашения по ссылке/QR/Install Referrer (исходный скоуп 81) | Телефон + WhatsApp-код и код пациента (Фаза 78) | 2026-11-26 | Нативной сборки не нужно; домен только для кабинета (`desk.terenai.kz`) |
| `pending` ставил любой код без роли | `observerLinks` со статусами и согласием пациента | Фаза 78 | Доступ только при `active` |
| Шлюз врача не существовал | `convex/doctor/gateway.ts` + R1–R8 | Фаза 80 | Все новые функции врача только через билдеры |

**Deprecated/outdated:** `OBS-01` текст «Кто-то хочет наблюдать» для врача — заменяется новым `OBS-02`. Описание D-18 Фазы 80 (домен `terenai-desk.kz`) устарело.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Проверка кода локально по хешу (отправка `CustomCode`) допустима вместо Twilio VerificationCheck: CONTEXT.md в Claude's Discretion пишет «Twilio Verify check» | Pattern 1 | Если пользователь требует именно Twilio check, нужен `verifiedDoctorAction` либо схема со scheduled action; больше кода, асинхронность. Подтвердить до планирования |
| A2 | Twilio при `CustomCode` и повторной отправке в 10-минутном окне доставляет новый (а не прежний) код | Pattern 1, Pitfall 7 | Врач вводит новый код, а у пациента старый; нужна проверка в UAT, запасной вариант описан |
| A3 | Трактовка D-08: полный номер удаляется при конвертации в связь, маска живёт до активации/истечения | Pattern 5 | Если «активация» = конвертация в `pending`, то маску в статусе «ждёт подтверждения» показывать нельзя (противоречит D-11) |
| A4 | Отдельные лимитеры `connect*` вместо `otpSend`/`otpSendGlobal` (чтобы врачи не расходовали бюджет входа пациентов) | Pattern 4 | Если пользователь хочет общий `otpSendGlobal`, Twilio-расход под единым потолком, но врачи могут блокировать вход пациентов |
| A5 | `authAccounts.phoneVerified` выставляется только после подтверждения кода (по исходникам 0.0.90 `createOrUpdateAccount`) | Pattern 2 | Если у старых аккаунтов поле пусто, сопоставление пропустит их; запасной путь через `users.phoneVerificationTime` |
| A6 | Twilio лимиты: 5 проверок на verification (60202), порог отправок 60203; значения приведены из поиска, не из официального списка ошибок | Pattern 1 | Влияет только на тексты ошибок и справочные цифры; рабочие лимиты задаются нашими лимитерами |
| A7 | Белый список целей push в `NotificationsProvider.tsx` проверяется по `url`, а не по id | Pattern 3 | `OBS-02` может не открывать вкладку; проверить при реализации |
| A8 | Публичные `redeemCode`/`cancelRequest` остаются доступными web-врачу напрямую (без шлюза/аудита) | Pattern 3 | Не регрессия фазы; при желании закрыть отдельной задачей (запрет для `doctor-password` аккаунтов) |

## Open Questions (RESOLVED)

1. **Поведение Twilio при повторной отправке с `CustomCode` в 10-минутном окне**
   - Что известно: для кодов Twilio повтор возвращает тот же токен; для CustomCode не документировано.
   - Что неясно: доставляется ли новый код.
   - Рекомендация: ручной UAT на реальном номере; в плане предусмотреть задачу-чекпоинт.
   - RESOLVED: закрывается ручным UAT в 81-13 (чекпоинт, шаг 3: повторная отправка в 10-минутном окне и ввод нового кода на реальном номере).
2. **Подтвердить отклонение A1 (локальная проверка вместо VerificationCheck)** — пользователь/планировщик.
   - RESOLVED: принято решением оркестратора R-1 (код проверяется локально по SHA-256 хешу в `phoneConnections`, планы 81-05/81-07); пользователь подтверждает в блоке «Решения для подтверждения» чекпоинта 81-13.
3. **Общий или отдельный глобальный лимит для кода пациента (путь Б)** — `observerCodeGlobal` общий с приложением (рекомендация: оставить общий, как в Фазе 78).
   - RESOLVED: общий `observerCodeGlobal` с приложением (81-06, `redeemPatientCode`).
4. **Что показывать врачу после истечения pending-связи (14 д)**: строка `phoneConnections` с маской и «Истекло, создать заново» 7 суток, затем удалить (рекомендация) либо удалять сразу.
   - RESOLVED: строка со статусом `expired` и маской показывается 7 суток, затем удаляется кроном (81-09).
5. **Пациент найден, но `resolveTransition` вернул `cooldown`/`noop`:** какой текст врачу (рекомендация: «Подключение сейчас недоступно, повторите позже» без раскрытия, что пациент отклонил).
   - RESOLVED: нейтральный статус `unavailable` в ответе бэкенда (81-07) и нейтральный текст в кабинете (81-12).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Twilio Verify (WhatsApp, Custom Code) | Путь А, отправка кода | ✓ (используется входом пациентов; на деплойменте не проверялось из этой сессии) | — | Нет: путь А блокируется; путь Б работает независимо |
| Node/npm, vitest, convex-test | Тесты CalYo/TerenDesk | ✓ (в репозиториях) | vitest 5.1.1, convex-test 0.0.41 | — |
| Convex dev/prod деплоймент с `TWILIO_*` | Реальная отправка | не проверялось | — | Заглушка `fetch` в тестах; ручной UAT на dev |
| TerenDesk на Vercel (`desk.terenai.kz`, dev) | UI | по решению D-18 только dev | — | Локальный `next dev` |

**Missing dependencies with no fallback:** не выявлено в рамках исследования (наличие `TWILIO_*` на dev-деплойменте проверить при UAT).
**Missing dependencies with fallback:** реальная доставка WhatsApp в автотестах — `vi.stubGlobal("fetch")`.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | CalYo: vitest 5.1.1 + convex-test 0.0.41 + `@convex-dev/rate-limiter/test`, среда `edge-runtime` ([VERIFIED: vitest.config.ts]). TerenDesk: vitest 5.1.1 |
| Config file | `/Users/smatov/GitLab/CalYo/vitest.config.ts` (`include: convex/**/*.test.ts`), `/Users/smatov/GitLab/TerenDesk/vitest.config.ts` |
| Quick run command | `npx vitest run convex/doctor/connect` (CalYo) / `npx vitest run lib` (TerenDesk) |
| Full suite command | CalYo: `npx vitest run && npm run check:doctorGate && npm run check:doctorApi && node scripts/checks/observerGate.check.mjs && npx tsc --noEmit && npx eslint .`; TerenDesk: `npx vitest run && npm run build` |

`makeTest()` (`convex/test.setup.ts`) уже регистрирует rate-limiter; фикстуры `seedDoctorAccount`, `asSession`, `seedPatientLink` (`convex/test.fixtures.ts`) покрывают врача/сессию/2FA/клинику. Для пациентов с телефоном добавить фикстуру `seedPhonePatient(t, phone, {verified})` (users + `authAccounts` + `profiles`).

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| INVITE-01 | startPhone списывает лимит нового номера, 21-й номер за сутки -> `rate_limited`; повторная отправка того же номера не тратит дневной лимит | unit (convex-test) | `npx vitest run convex/doctor/connect/startPhone.test.ts` | ❌ Wave 0 |
| INVITE-01 | confirmPhone: верный код -> confirmed; неверный -> attempts++ без throw; 6-я попытка -> locked; истёкший код -> `code_expired`; чужая строка -> `not_found` (BOLA) | unit | `npx vitest run convex/doctor/connect/confirmPhone.test.ts` | ❌ Wave 0 |
| INVITE-01 | Не-verified/без 2FA/пациентский аккаунт -> Denied на всех функциях; `access_denied` в аудите | unit | `npx vitest run convex/doctor/connect/gate.test.ts` | ❌ Wave 0 |
| INVITE-01 | sendCode: fetch заглушка 201 -> `sent`; ошибка Twilio 63015 -> `failed/CHANNEL_UNREACHABLE`; в БД и аудите нет номера и кода | unit (stub fetch) | `npx vitest run convex/doctor/connect/sendCode.test.ts` | ❌ Wave 0 |
| INVITE-02 | Пациент с подтверждённым phone -> сразу `pending`+push; неподтверждённый users (призрак) НЕ матчится | unit | `npx vitest run convex/doctor/connect/matchExisting.test.ts` | ❌ Wave 0 |
| INVITE-02 | Хук входа: `createOrUpdateUser` (type verification) с номером из `phoneConnections` -> `claimByPhone` создаёт `pending`, `requestedAt = now`, phone удалён; при `type:"phone"` (отправка кода) не срабатывает; сбой claim не ломает вход | unit | `npx vitest run convex/connect/claimByPhone.test.ts convex/utils/authUserLinking.test.ts` | ❌ Wave 0 (второй файл существует, расширить) |
| INVITE-02 | Срок 30 дней: cron переводит `awaiting_install` в `expired` и удаляет phone; срок `pending` 14 дней считается от конвертации | unit (fake timers) | `npx vitest run convex/connect/expirePhoneConnections.test.ts` | ❌ Wave 0 |
| INVITE-03 | Путь Б: верный код -> `pending`; неверный/форма -> нейтрально; лимиты `observerCode*` списываются и не откатываются; self-code невозможен | unit | `npx vitest run convex/doctor/connect/redeemPatientCode.test.ts` | ❌ Wave 0 |
| INVITE-03 | Характеризационные тесты `redeemCode` до рефакторинга (legacy `supportsPending`, cooldown, cap 20, push dedup) | unit | `npx vitest run convex/observers/redeemCode.test.ts` | ❌ Wave 0 |
| INVITE-04 | listPending: только свои строки, маска без полного номера, статусы, срок; cancel: только своя строка, `pending` -> `revoked/endedBy observer`, строка очищена | unit | `npx vitest run convex/doctor/connect/list.test.ts` | ❌ Wave 0 |
| INVITE-04 | Удаление: accept/decline/expire/cancel очищают `phoneConnections`; ответ query/логи/аудит не содержат E.164 | unit | `npx vitest run convex/connect/cleanup.test.ts` | ❌ Wave 0 |
| INVITE-05 | Никакой путь не создаёт `active`; врач не читает данные пациента при `pending` (`hasActiveObserverLink` false) | unit | `npx vitest run convex/doctor/connect/consent.test.ts` | ❌ Wave 0 |
| INVITE-05 | Статические проверки: нет `throw` после лимитов в новых файлах; R1–R8; манифест TerenDesk совпадает | static | `npm run check:doctorGate && npm run check:doctorApi && node scripts/checks/observerGate.check.mjs` | ✅ (расширить) |
| Pure | `normalizePhone` (+7/8/пробелы/скобки/страны вне списка/длина), `phoneMask` | unit (vitest в `convex/**` не подходит по include; чистые модули проверять через `scripts/checks/*.check.mjs` по образцу `phoneCountries.check.mjs`, либо расширить `include` в `vitest.config.ts` на `lib/**/*.test.ts`) | `node scripts/checks/phone.check.mjs` | ❌ Wave 0 |
| TerenDesk | zod-схемы, маппинг кодов в тексты, `convexApi.test.ts` (манифест = ссылки) | unit | `npx vitest run lib` | частично ✅ (расширить) |

Безопасностно-критичные сценарии, обязательные в тестах: (1) брутфорс кода А.2 (5 попыток -> блок, смена кода требует новую отправку, лимит 3/ч); (2) BOLA: врач B не может `confirm/cancel/get` строку врача A; (3) отсутствие утечки E.164 в ответах, `auditEvents`, логах (поиск подстроки номера в сериализованных данных); (4) `accessPatient`-подобный доступ к данным при `pending` запрещён; (5) пациент-аккаунт/неподтверждённый врач/без 2FA отклонён; (6) rate-limit не откатывается при `ok:false`.

### Sampling Rate
- **Per task commit:** `npx vitest run <затронутый файл> && npm run check:doctorGate && npx tsc --noEmit`
- **Per wave merge:** полный набор из «Full suite command» обоих репозиториев
- **Phase gate:** полный набор зелёный перед `/gsd:verify-work`; ручной UAT: реальная отправка WhatsApp, повторная отправка, вход пациента по номеру, push и запрос «Врач · Клиника»

### Wave 0 Gaps
- [ ] `convex/observers/redeemCode.test.ts` — характеризация до рефакторинга ядра
- [ ] Тесты по таблице выше (файлы `convex/doctor/connect/*.test.ts`, `convex/connect/*.test.ts`)
- [ ] `convex/test.fixtures.ts` — `seedPhonePatient`
- [ ] `vitest.config.ts` — при необходимости `include` для `lib/**/*.test.ts`, либо `scripts/checks/phone.check.mjs`
- [ ] Обновить `observerGate.check.mjs`/`doctorGate.check.mjs` под новую структуру
- [ ] Новых пакетов для тестов не требуется

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Врач: шлюз Фазы 80 (пароль + TOTP 12 ч, verified). Подтверждение владения номером: одноразовый код 6 цифр, TTL 10 мин, до 5 попыток |
| V3 Session Management | no (новых сессий нет) | Сессии врача уже в шлюзе; пациентские сессии не создаются |
| V4 Access Control | yes | `verifiedDoctorMutation`/`doctorQuery`; строка принадлежит `ctx.gate.userId` (BOLA); `pending` не открывает данные (`hasActiveObserverLink`) |
| V5 Input Validation | yes | Серверная `normalizePhone` + `v.*` валидаторы Convex + zod в Server Actions; код `^\d{6}$`/`^\d{5}$` |
| V6 Cryptography | yes | Хеш кода SHA-256 с привязкой к `connectionId` (код живёт 10 мин, 6 цифр); генерация только `generateNumericToken`; ничего самописного сверх хеша |
| V7 Logging | yes | Аудит без номера/кода; `logError` только с `maskPhone`; запрет `console.log` (R8) |
| V8 Data Protection | yes | E.164 удаляется при конвертации/истечении; маска до активации; PII минимально |

### Known Threat Patterns for Convex + Twilio + Next

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Спам WhatsApp на чужие номера, расходы Twilio | DoS / Spoofing | 20 новых номеров/сутки на врача, 3/час на номер, `connectGlobal`, только verified-врач |
| Перебор 6-значного кода врачом | Tampering / EoP | `attempts <= 5`, `connectCodeAttempt`, TTL 10 мин, новая отправка ограничена; не `throw` (T-78-19) |
| Перебор 5-значного кода пациента (путь Б) | Information Disclosure | `observerCodeGlobal/Redeem/Guess` как T-78-19; нейтральные ответы |
| IDOR/BOLA по `connectionId`/`linkId` | Elevation of Privilege | Проверка `row.doctorUserId === ctx.gate.userId`; нет `userId` в args (R3) |
| Захват чужой связи через неподтверждённый `users` по номеру | Spoofing | Матчинг только по подтверждённому `authAccounts.phoneVerified`; хук на `type: "verification"` |
| Доступ к данным без согласия | Elevation of Privilege | Создаётся только `pending` (`resolveTransition("request")`); `hasActiveObserverLink` требует `active`; тест INVITE-05 |
| Утечка номера/кода в логи, аудит, ответы | Information Disclosure | Аудит без PII; `maskPhone`; маска в ответах списка; открытый код не персистится |
| Подмена номера через Telegram-вход | Spoofing | Telegram-вход тоже подтверждает номер OTP; сопоставление по `phoneVerified` обоих провайдеров |
| Исчерпание бюджета входа пациентов врачами | DoS | Отдельные лимитеры `connect*`, не `otpSend`/`otpSendGlobal` |
| Спам-запросами/push пациенту | DoS | Потолок 20 pending, dedup push 24 ч, cooldown 24 ч (ядро Фазы 78) |

## Sources

### Primary (HIGH confidence)
- Код CalYo (прочитан напрямую): `convex/WhatsAppOTP.ts`, `TelegramOTP.ts`, `utils/otpErrors.ts`, `rateLimit.ts`, `auth.ts`, `utils/authUserLinking.ts`, `observers/{redeemCode,generateCode,cancelRequest,respondToRequest,getIncomingRequests,expirePendingLinks}.ts`, `observers/utils/{pairLinks,observerSummary}.ts`, `tables/{observerLinks,doctors,auditEvents,accessLogs}.ts`, `doctor/gateway.ts`, `admin/verifyDoctor.ts`, `test.setup.ts`, `test.fixtures.ts`, `lib/observers/linkStatus.ts`, `lib/auth/{otpLength,phoneCountries}.ts`, `scripts/checks/{doctorGate,doctorApiContract,observerGate}.check.mjs`, `crons.ts`
- `node_modules/@convex-dev/auth/dist/server/implementation/{users,mutations/verifyCodeAndSignIn,mutations/createVerificationCode}.js` и `providers/Phone.js` (версия 0.0.90) — двойной вызов `createOrUpdateUser`, поля `authAccounts.phoneVerified`
- Код TerenDesk: `app/(cabinet)/{layout,page}.tsx`, `app/actions/{admin,totp}.ts`, `lib/{convexApi,convexServer,validation}.ts`, `lib/convexApi.manifest.json`, `components/auth/CodeInput.tsx`, `components/cabinet/*`
- https://www.twilio.com/docs/verify/api/verification-check — endpoint, поля, статусы, 404 после завершения, 10 минут
- https://www.twilio.com/docs/verify/api/customization-options — включение Custom Verification Code, параметр `customCode`, рекомендация feedback

### Secondary (MEDIUM confidence)
- https://www.twilio.com/docs/verify/api/rate-limits-and-timeouts — срок кода 10 минут, повтор в окне возвращает тот же токен
- Страницы ошибок Twilio 60202/60203 (результаты поиска): 5 проверок на verification, 429

### Tertiary (LOW confidence)
- Поведение `CustomCode` при повторной отправке и поддержка VerificationCheck для кастомных кодов (в официальных страницах прямо не описано; отмечено как A2/Open Question 1)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — всё есть в репозитории, новых пакетов нет
- Architecture: MEDIUM-HIGH — механика Convex Auth сверена по исходникам, но интеграционное поведение Twilio CustomCode и «призрачного» пользователя проверять тестами
- Pitfalls: HIGH — основаны на статических проверках репозитория и коде Фазы 78/80

**Research date:** 2026-11-26
**Valid until:** 2026-12-26 (Twilio API и версия `@convex-dev/auth` стабильны; при обновлении `@convex-dev/auth` пересверить `createOrUpdateUser` и `users.js`)
