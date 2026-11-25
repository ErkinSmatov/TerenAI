---
phase: 80-terendesk
reviewed: 2026-11-26T00:00:00Z
depth: standard
files_reviewed: 126
status: issues_found
findings:
  critical: 1
  warning: 18
  info: 13
  total: 32
---

# Phase 80: Code Review Report

Два независимых ревью: бэкенд CalYo (53 файла: 1 Critical, 7 Warning, 7 Info) и фронтенд TerenDesk (73 файла: 0 Critical, 11 Warning, 6 Info). Идентификаторы внутри частей независимы (CR-01 и WR-01 есть в каждой по отдельности). Код ревьюерами не правился. Критическое замечание CR-01 подтверждено чтением convex/admin/resetTotp.ts.

# Часть A. Бэкенд (CalYo, Convex)


# Фаза 80: отчёт ревью бэкенда (Convex)

Глубина: standard. Все продуктовые файлы прочитаны целиком. Тесты просмотрены выборочно (названия кейсов, skip/only нет).

## Общая оценка

Шлюз (`resolveInner`) сделан аккуратно. Актор берётся только из сессии, сессия сверяется с `authSessions`, 2FA привязан к `sessionId`, отказ мутации возвращается без throw, поэтому аудит не откатывается. Шифрование TOTP корректное: AES-256-GCM, случайный IV 12 байт, AAD равен userId, длина ключа проверяется. Replay закрыт через `lastUsedStep`. Брутфорс ограничен лимитером на userId. Секреты и коды в логи и аудит не попадают.

Главный пробел: сброс TOTP не отзывает уже открытые сессии. Остальное касается устойчивости: спам аудита, усечение списков, повторные письма и дефолтные домены.

## Critical

### CR-01: resetTotp не отзывает authSessions, и открытая сессия сразу перенастраивает 2FA

**Файл:** `convex/admin/resetTotp.ts:13-22`
**Проблема:** Сброс удаляет `doctorTotp` и `doctorSessions`, но строки `authSessions` и refresh-токены остаются. После сброса любая ранее открытая сессия, например украденная, проходит уровень `authed`. Тогда `beginTotpEnrollment` (`convex/doctor/auth/beginTotpEnrollment.ts:21-41`) видит отсутствие записи и выдаёт новый секрет. Следом `confirmTotpEnrollment` создаёт `doctorSessions`. Итог: сброс, который админ делает после ручной проверки личности (D-06), позволяет владельцу украденной сессии получить 2FA. Сам врач при этом может остаться без доступа. Для `authed` в `resolveInner` нет проверки "свежести" входа.
**Исправление:** в `resetTotp` удалить все `authSessions` пользователя (индекс `userId`) и связанные `authRefreshTokens`, чтобы врач вошёл заново паролем. Дополнительно сбросить лимитер `doctorTotpFail` для userId (`rateLimiter.reset`). Пример:
```ts
const authSessions = await ctx.db
  .query("authSessions")
  .withIndex("userId", (q) => q.eq("userId", doctor.userId))
  .collect();
for (const s of authSessions) await ctx.db.delete(s._id);
```
Рефреш-токены можно удалить через индекс `sessionId`.

## Warnings

### WR-01: неаутентифицированный вызов любой гейтнутой мутации пишет строку в auditEvents

**Файл:** `convex/doctor/gateway.ts:140-148`
**Проблема:** Все мутации публичные. При отказе `unauthenticated` без актора, как и при `not_doctor_account` от любого пациента, `runGatedMutation` вставляет `access_denied`. Анонимный клиент может циклом раздувать таблицу без ограничений и забить журнал безопасности шумом. Таблица бессрочная (не удаляется с аккаунтом). Расследования затрудняются, расходуется квота.
**Исправление:** для `unauthenticated` без `actorUserId` аудит не писать, либо ограничить лимитером с ключом `fn` (глобальный потолок). Дедуплицировать повторы `(actor, fn, code)` за короткое окно.

### WR-02: listDoctors усекает до 200 строк до сортировки, новые заявки могут не показываться

**Файл:** `convex/admin/listDoctors.ts:16-22`
**Проблема:** `.take(200)` берёт первые 200 по индексу `byOriginAndStatus`, то есть самые старые по `_creationTime`. Затем идёт сортировка по `createdAt` в памяти. При более чем 200 заявках в статусе новые pending не видны админу. Усечение молчаливое. Та же картина в `listClinics.ts:7` (`take(500)`), плюс `doctorCount` собирается через `.collect()` без лимита.
**Исправление:** `.order("desc").take(N)` по индексу (последний ключ индекса это `_creationTime`), вернуть признак `truncated` или сделать пагинацию. Для `doctorCount` хранить счётчик либо лимитировать.

### WR-03: verifyDoctor и rejectDoctor без защиты от повторного и недопустимого перехода

**Файлы:** `convex/admin/verifyDoctor.ts:9-36`, `convex/admin/rejectDoctor.ts:9-26`
**Проблема:** Статус `doctor.status` не проверяется. Повторное подтверждение уже verified-врача перезаписывает `verifiedAt` и `verifiedBy` и снова шлёт письмо. Повторный отказ rejected-врачу тоже шлёт письмо и обновляет `rejectedAt`. Двойной клик или два админа дают дубли писем и искажённый аудит.
**Исправление:** при совпадении статуса вернуть `{ ok: true }` или `{ code: "no_change" }` без записи, письма и аудита. Комментарий в `verifyDoctor` говорит "pending/rejected -> verified", а код этого не обеспечивает.

### WR-04: дефолтные домены писем не совпадают с принятым решением и ведут на посторонний адрес

**Файлы:** `convex/admin/sendDecisionEmail.ts:14-15`, `convex/ResendDoctorEmail.ts:6-7`
**Проблема:** Дефолт `DOCTOR_SITE_URL` равен `https://terenai-desk.kz`, а решение D-18 — `desk.terenai.kz` (память проекта). Если переменная не задана в проде, врачу уйдёт ссылка на чужой или несуществующий домен. Это риск фишинга: письмо о подтверждении приводит на домен, которым проект не владеет. Дефолтный `from` на `terenaiapp.com` тоже расходится с `info@terenai.kz`.
**Исправление:** убрать дефолты и падать явно при отсутствии `DOCTOR_SITE_URL`, `DOCTOR_EMAIL_FROM`, `AUTH_RESEND_KEY`. Либо поставить дефолт `https://desk.terenai.kz`.

### WR-05: лимиты checkAuthLimit позволяют заблокировать чужой сброс пароля и регистрацию

**Файлы:** `convex/auth.ts:59-69`, `convex/doctor/checkAuthLimit.ts:16-26`
**Проблема:** Лимит ключуется по email из запроса, а не по клиенту. Любой может 5 раз за час вызвать `flow:"reset"` на чужой email и заблокировать жертве сброс пароля. Глобальный `doctorSignUpGlobal` (200 в сутки) исчерпывается запросами с произвольными email, и регистрация врачей падает для всех. В `signUp` перед проверкой глобального лимита списывается `perEmail`, и оба счётчика тратятся даже при отказе одного.
**Исправление:** принять риск осознанно и задокументировать. Либо ключевать дополнительно по IP (через HTTP-слой) и не списывать глобальный счётчик при отказе по email. Рассмотреть капчу.

### WR-06: нормализация email применяется только в profile(), а signIn и reset используют сырой params.email

**Файл:** `convex/auth.ts:46-49`, `convex/auth.ts:59-70`
**Проблема:** `profile()` приводит email к нижнему регистру при `signUp`. Дефолтный `Password.authorize` для `signIn` (и, насколько известно, для `reset`) ищет аккаунт по `params.email` как есть. Тогда вход с `Doctor@Mail.com` не находит аккаунт, созданный как `doctor@mail.com`, если клиент сам не нормализует. Ограничитель же в `authorize` нормализует email, и ключи рассинхронизируются. Проверить по `node_modules/@convex-dev/auth` (версия 0.0.90) и клиенту TerenDesk.
**Исправление:** в обёртке `authorize` нормализовать `params.email` для всех flow до вызова базового `authorize`:
```ts
const p = { ...params, email: normalizeEmail(params.email) };
```

### WR-07: recordSessionStart: хрупкая дедупликация и неверное использование meta.code

**Файл:** `convex/doctor/auth/recordSessionStart.ts:12-25`
**Проблема:** Дедупликация смотрит только последние 20 событий актора. Если между входом и повторным вызовом набралось более 20 событий (например, `totp_failed` при подборе), в журнал добавляется дубль `password_sign_in`. Идентификатор сессии кладётся в поле `code`, смысл которого "код отказа". Путаница при выборках. К тому же запись о входе делает клиент, поэтому неудачные попытки пароля и обход вызова (сессия без записи) в журнал не попадают. Журнал безопасности не полон.
**Исправление:** добавить в `auditMetaValidator` отдельное поле `sessionId` и/или индекс по нему. Писать вход из серверного колбэка Convex Auth (`afterUserCreatedOrUpdated` или события провайдера), а не из клиентской мутации.

## Info

### IN-01: createPlatformAdmin не проверяет подтверждённость email

**Файл:** `convex/admin/createPlatformAdmin.ts:15-27`
**Проблема:** Не проверяется `account.emailVerified` и наличие web-строки `doctors`. Админ-роль выдаётся любому аккаунту с таким email, включая неподтверждённый.
**Исправление:** требовать `account.emailVerified !== undefined`. Лог ошибки не должен содержать email (сейчас не содержит, это верно).

### IN-02: сброс TOTP невозможен для админа без профиля врача

**Файл:** `convex/admin/resetTotp.ts:10-12`
**Проблема:** Принимается только `doctorId` строки `doctors`. У платформенного админа такой строки нет (`completeRegistration` блокирует админов), поэтому потерянный TOTP админа сбросить штатным путём нельзя.
**Исправление:** добавить internal-мутацию сброса для админа (по `convex run`) либо документировать процедуру.

### IN-03: lastUsedStep принимает будущий шаг и блокирует текущий

**Файл:** `convex/utils/totp.ts:34-41`
**Проблема:** Окно ±1 допускает код следующего шага. После его использования `lastUsedStep = n+1`, и актуальные коды шагов n и n+1 отвергаются, пока шаг не продвинется. Редкий сбой UX, на безопасность не влияет.
**Исправление:** принято как есть, либо возвращать шаг ближе к `now`.

### IN-04: письма врачу отправляются без обработки сбоя и ретраев

**Файл:** `convex/admin/sendDecisionEmail.ts:23-25`, `convex/admin/verifyDoctor.ts:30-36`
**Проблема:** Ошибка Resend бросает исключение в запланированном action. Автоповтора нет, админ об отказе не узнаёт, врач письма не получит. Имя врача подставляется в plain text без ограничений.
**Исправление:** записывать флаг доставки или использовать ретрай-компонент. Обрезать `fullName`.

### IN-05: просрочённые doctorSessions и записи не чистятся

**Файлы:** `convex/doctor/auth/verifyTotp.ts:29-31`, `convex/tables/doctorSessions.ts`
**Проблема:** Просроченные строки остаются до выхода или удаления аккаунта. В `verifyTotp` просроченная строка той же сессии даёт вечный `session_expired` (врачу нужно перелогиниться, это по D-07 допустимо, но стоит сказать об этом в UI). Cron-очистки нет.
**Исправление:** добавить периодическую internal-мутацию удаления просрочённых строк.

### IN-06: слабые места статической проверки doctorGate.check.mjs

**Файл:** `scripts/checks/doctorGate.check.mjs:30-37,54,63-65,72-82`
**Проблема:** Файлы с двумя и более точками в имени (`x.y.ts`) полностью пропускаются проверкой. R2 смотрит только первый `export default`. R3 ловит лишь `userId: v.` в одну строку. R4 работает только на gateway.ts и вырезает всё до первого `return`. Проверка легко обходится, поэтому не стоит принимать её зелёный статус за доказательство.
**Исправление:** исключать по списку `*.test.ts`, `*.fixtures.ts`, `*.setup.ts`, а не по числу точек. Для R3 использовать AST (TypeScript compiler API).

### IN-07: приведения типов и мелочи в шлюзе

**Файл:** `convex/doctor/gateway.ts:174-175,186-193,205-213`
**Проблема:** `as never` и `as unknown as` отключают типизацию билдеров. Параметр `roles` у уровней `authed` и `doctor` молча игнорируется. Параметр `name` в `queryBuilder` не используется. В `deleteUser.ts` не чистятся ссылки `clinics.createdBy` и `doctors.verifiedBy` на удалённого пользователя. В `admin/getDoctor` чтение PII (email, телефон) не журналируется.
**Исправление:** сузить касты, добавить проверку `roles` на допустимые уровни, журналировать просмотр карточки (отдельное событие).

---

_Reviewed: 2026-11-26_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_



# Часть B. Фронтенд (TerenDesk, Next.js)


# Phase 80: Code Review Report (фронтенд TerenDesk)

**Depth:** standard. **Status:** issues_found

## Summary

Критических уязвимостей не найдено.
- Секреты в клиентский код не попадают. `lib/convexServer.ts`, `lib/stage.ts` и `lib/adminGuard.ts` помечены `server-only`.
- Токен читается из httpOnly cookie на сервере.
- Открытых редиректов нет: все цели редиректов формируются сервером из фиксированного набора в `routeForStage` и `mapTotpResult`.
- XSS не обнаружено: нет `dangerouslySetInnerHTML`, React экранирует данные врача.
- CSP с nonce и `strict-dynamic` настроена корректно.
- Права в Server Actions фактически проверяет шлюз Convex. Клиентская часть передаёт токен и валидирует аргументы через zod.

Основные проблемы:
- потеря формы и вводящее в заблуждение сообщение при сбросе пароля;
- пароль остаётся в памяти клиента;
- сломанная связь ошибок с полями пароля (a11y);
- рассинхронизация UI в карточке врача;
- нет границ ошибок и обработки исключений Convex;
- хрупкая классификация ошибок Convex Auth в production.

## Structural Findings (fallow)

Структурный pre-pass не передавался.

## Narrative Findings (AI reviewer)

## Warnings

### WR-01: После успешного сброса пароля форма пропадает, ошибка последующего шага скрыта

**File:** `app/(auth)/reset-password/confirm/ResetConfirmForm.tsx:79-86` (ранний return на 32-46)

**Issue:** `clearCredentials()` вызывается до `afterPasswordSignIn()`. Контекст обнуляется, `email` становится пустым, и компонент перерисовывается в ветку `if (!email)`. Пользователь видит «Данные для сброса не сохранились. Запросите код ещё раз», хотя пароль уже сброшен. Если `afterPasswordSignIn` бросит исключение (сеть, Convex), `setFormError` пишется в форму, которой уже нет на экране. Пользователь остаётся на экране с вводящим в заблуждение текстом и без возможности повторить.

**Fix:** вызывать `clearCredentials()` после `router.replace(redirectTo)` или в `finally`. Либо сохранить `email` в локальной переменной и не рендерить ветку «не сохранились», пока `pending`:
```tsx
await signIn(...);
const { redirectTo } = await afterPasswordSignIn();
router.replace(redirectTo);
clearCredentials();
```

### WR-02: Пароль остаётся в React-контексте после завершения входа или регистрации

**File:** `components/auth/PendingCredentials.tsx:16-33`, `app/(auth)/sign-in/SignInForm.tsx:70`, `app/(auth)/sign-up/SignUpForm.tsx:73`, `app/(auth)/verify-email/VerifyEmailForm.tsx:61-63`

**Issue:** `PendingCredentialsProvider` живёт в `(auth)/layout.tsx` и не размонтируется при переходах внутри группы (`/verify-email`, `/totp`, `/totp-setup`, `/register/profile`). `clearCredentials()` вызывает только `ResetConfirmForm`. После успешной проверки email пароль и email остаются в состоянии до полной перезагрузки. Он доступен любому компоненту под провайдером и виден в React DevTools. Комментарий в файле обещает, что данные живут только на время шагов.

**Fix:** вызывать `clearCredentials()` в `VerifyEmailForm` после успешного `afterPasswordSignIn`. Также вызывать его в `SignUpForm` при `result.signingIn` и в `SignInForm` перед `router.replace`. Рассмотреть хранение пароля только пока открыт `/verify-email` (очистка в `useEffect` cleanup).

### WR-03: `PasswordInput` затирает `aria-describedby`, ошибки поля пароля не связаны с полем

**File:** `components/auth/PasswordInput.tsx:31`, `app/(auth)/sign-up/SignUpForm.tsx:96-103`, `app/(auth)/reset-password/confirm/ResetConfirmForm.tsx:106-113`

**Issue:** `aria-describedby={showHint ? resolvedHintId : props["aria-describedby"]}` стоит после `{...props}`. Когда `showHint=true` (поле «Пароль» в sign-up и «Новый пароль» в reset-confirm), переданное значение отбрасывается. Скринридер не получает текст ошибки валидации (`password-error`, `newPassword-error`). Сами формы `aria-describedby` для этих полей и не передают, а `FieldError` без `role="alert"` не озвучивается. Для остальных полей ошибки в `SignInForm` и `SignUpForm.passwordConfirm` связаны корректно.

**Fix:** склеивать идентификаторы и передавать из форм:
```tsx
const described = [showHint ? resolvedHintId : null, props["aria-describedby"]].filter(Boolean).join(" ") || undefined;
```
В `SignUpForm` передавать `aria-describedby={errors.password ? "password-error" : undefined}`, аналогично `newPassword` в reset-confirm.

### WR-04: Состояние селектов в карточке врача расходится с сервером при отказе и после refresh

**File:** `components/admin/DoctorActions.tsx:62-63, 86-94`

**Issue:** `changeClinic` и `changeRole` сразу меняют локальное состояние и только потом вызывают action. При ответе `ok:false` (например `clinic_required`, если выбрана клиника без роли) состояние не откатывается. Селект показывает значение, которого на сервере нет. Начальные значения берутся из props через `useState` и не синхронизируются после `router.refresh()`, поэтому серверные данные не доходят до UI. Выбор клиники при пустой роли гарантированно даёт ошибку «Выберите клинику и роль», при этом `canVerify` становится true. Кнопка «Подтвердить врача» доступна, а привязки на сервере нет.

**Fix:** запоминать предыдущее значение и откатывать при `!result.ok`. Применять привязку явной кнопкой «Сохранить» вместе с ролью либо вызывать link и setRole одним действием. Для синхронизации с props использовать `key={clinicId + clinicRole}` на `DoctorActions`.

### WR-05: Нет границ ошибок и обработки исключений Convex в серверных вызовах

**File:** `lib/convexServer.ts:12-28`, `lib/stage.ts:36-39`, `app/(cabinet)/layout.tsx:11,19`, `app/admin/**/page.tsx`

**Issue:** `fetchQuery` и `fetchMutation` не обёрнуты в try/catch. Сетевая ошибка, недоступный Convex или `ArgumentValidationError` доходят до Next. В списке файлов нет `app/error.tsx`, `global-error.tsx` и `not-found.tsx`, поэтому пользователь видит стандартную страницу ошибки. Для `afterPasswordSignIn` исключение на клиенте показывается как ошибка входа, хотя сессия уже создана.

**Fix:** добавить `app/error.tsx` и `app/global-error.tsx` на русском языке. В `callQuery` и `callMutation` ловить сетевые исключения и возвращать типизированный `Denied`/`{ok:false,code:"network"}`, либо оставить throw только для неожиданных ошибок.

### WR-06: `/admin/doctors/[doctorId]` не валидирует параметр; неверный id даёт 500 вместо 404

**File:** `app/admin/doctors/[doctorId]/page.tsx:26-34`

**Issue:** `doctorId` из URL приводится `as DoctorId` без проверки. Некорректный формат Convex Id (`/admin/doctors/abc`) вызывает `ArgumentValidationError`, то есть необработанное исключение и страницу 500, а не `notFound()`. Также приведение `doctorResult as Parameters<typeof redirectDenied>[0]` обходит исчерпывающую проверку типов.

**Fix:** предварительно проверить формат (zod/regex по `^[a-z0-9]{20,40}$`, либо try/catch вокруг `callQuery` с `notFound()`). Типизировать ветку через явный switch без `as`.

### WR-07: Тихий сбой `afterPasswordSignIn` приводит к возврату на /sign-in без сообщения

**File:** `app/actions/auth.ts:8-12`, `lib/convexServer.ts:16-17`

**Issue:** результат `recordSessionStart` игнорируется. Если cookie с токеном ещё не доступна серверу (гонка между клиентским `signIn` и записью cookie через прокси), `callMutation` возвращает `UNAUTHENTICATED`. `getStage` тоже возвращает `unauthenticated`, и `routeForStage` отправляет на `/sign-in`. Пользователь, который только что успешно ввёл пароль, видит ту же форму без пояснений, и аудит начала сессии не записан.

**Fix:** проверять результат мутации. При `unauthenticated` возвращать `{redirectTo: ..., error}` либо повторить один раз. Для `recordSessionStart` логировать (без данных) неуспех аудита.

### WR-08: Классификация ошибок Convex Auth зависит от текста сообщений, который в production скрывается

**File:** `lib/authErrors.ts:25-56`

**Issue:** `classifyAuthError` разбирает `error.message`. Convex в production заменяет текст серверных ошибок на «Server Error», если провайдер бросает обычный `Error`, а не `ConvexError` с `data`. Тогда неверный пароль, неверный и просроченный код попадают в `other` и показывают общее «Проверьте соединение». Тесты покрывают только строки из dev-режима. Проверить на dev-деплое с production-сборкой.

**Fix:** на бэкенде бросать `ConvexError({code})` и разбирать `error.data.code`. Хотя бы добавить тест с сообщением «Server Error» и явное поведение для него.

### WR-09: `SignOutButton` не сбрасывает `pending` и пробрасывает исключение

**File:** `components/auth/SignOutButton.tsx:24-28`

**Issue:** `try { await signOut() } finally { router.replace(...) }` не имеет `catch`. Ошибка `signOut` уходит как unhandled rejection, `pending` навсегда true, кнопка заблокирована. `router.replace("/sign-in")` выполнится, но сессия может остаться активной, и `sign-in/page.tsx` отправит пользователя обратно.

**Fix:** добавить `catch` с `toast.error`, `setPending(false)` в `finally`.

### WR-10: `DropdownMenuItem asChild` оборачивает `SignOutButton`, который не пробрасывает props

**File:** `components/auth/AccountMenu.tsx:24-26`, `components/auth/SignOutButton.tsx:11`

**Issue:** `asChild` передаёт дочернему компоненту `role="menuitem"`, `ref`, `tabIndex`, обработчики и `data-*`. `SignOutButton` принимает только `className` и отбрасывает остальное. Пункт теряет семантику `menuitem`, управление фокусом стрелками и закрытие меню по клавишам из Radix. Это ломает a11y и клавиатурную навигацию.

**Fix:** сделать `SignOutButton` пробрасывающим `...props` и `ref` на `Button` (React 19 допускает `ref` как prop). Либо выполнять выход через `onSelect` пункта меню.

### WR-11: `ResetRequestForm` при неизвестной ошибке тоже переходит на шаг подтверждения

**File:** `app/(auth)/reset-password/ResetRequestForm.tsx:46-57`

**Issue:** поглощаются все ошибки, кроме `rate_limited` и `network`. Для анти-перечисления это нужно, но при реальном сбое (неверная конфигурация провайдера, `other`) пользователь уходит на форму ввода кода, письмо не приходит, и причины он не видит. Состояние `sent` ставится прямо перед `router.push`, поэтому сообщение `NEUTRAL_MESSAGE` не показывается (мёртвый код).

**Fix:** показывать нейтральное сообщение, оставаясь на странице, или явно различать ошибки конфигурации. Убрать неиспользуемое `sent` либо отображать его.

## Info

### IN-01: `routeForStage` отправляет на `/sign-in` аутентифицированных при кодах `not_verified`, `no_clinic`, `forbidden_role`, `no_active_link`, `not_admin`

**File:** `lib/stage.ts:16-17`

Дефолтная ветка сливает разные отказы. `sign-in/page.tsx:20` защищает от цикла только проверкой префикса. Пользователь с активной сессией видит форму входа без объяснения. Добавить явные ветки либо страницу «Нет доступа».

### IN-02: Нет `object-src 'none'`, а `style-src 'unsafe-inline'` ослабляет CSP

**File:** `proxy.ts:25-39`

`default-src 'self'` покрывает `object-src`, но явный `object-src 'none'` стандартная практика. Для `connect-src` жёстко прописан `*.convex.cloud`; кастомный домен Convex не заработает без правки. `isPublicRoute` `"/reset-password(.*)"` матчит и `/reset-passwordXYZ`.

### IN-03: Устаревший комментарий

**File:** `next.config.ts:11`

«CSP с nonce добавляется в proxy.ts в плане 80-09», хотя CSP уже в `proxy.ts`. Обновить или удалить.

### IN-04: `lib/env.ts` требует `https://`

**File:** `lib/env.ts:3`

Локальный `convex dev` на `http://127.0.0.1:3210` не пройдёт, а `ConvexReactClient` создаётся на уровне модуля. Ошибка в клиентском бандле обрушит всё приложение. Добавить исключение для `NODE_ENV=development`.

### IN-05: `TotpSetup` не даёт повторить загрузку после ошибки

**File:** `app/(auth)/totp-setup/TotpSetup.tsx:32-43`

Флаг `started` не сбрасывается, кнопки «Повторить» нет. Текст ошибки советует «попробовать ещё раз», но единственный способ это перезагрузка страницы. Каждая перезагрузка выдаёт новый секрет, это ожидаемо, но стоит указать в тексте.

### IN-06: Мелочи

- `lib/convexApi.test.ts:15-26` сверяет две вручную поддерживаемые копии списка (`api` и manifest), то есть проверка почти тавтологична. Настоящая сверка с CalYo делается вне тестов.
- `lib/stage.ts:37` зачем-то загружает `convexServer` динамическим `import()`. Это разовая попытка обойти `server-only`; в `vitest` есть заглушка.
- `app/actions/totp.ts:38` `handleCode` не обрабатывает `already_enrolled` для `confirmTotpEnrollment` и отдаёт общее сообщение.
- `app/actions/registration.ts:21-24` при пустом `fieldErrors` клиент ничего не показывает.
- `validation.ts:57` допускает любой номер из 10-15 цифр, а сообщение `MSG.phone` требует формат +7.

---

_Reviewed: 2026-11-26_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

