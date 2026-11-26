---
phase: 81
slug: patient-connect
status: automated-green, manual-uat-pending
nyquist_compliant: true
wave_0_complete: true
created: 2026-11-26
---

# Phase 81 — Validation Strategy

> Контракт валидации фазы: что и как проверяется во время исполнения. Подробная карта «требование → тест» в `81-RESEARCH.md` (раздел Validation Architecture).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | CalYo: vitest 5.1.1 + convex-test 0.0.41 + `@convex-dev/rate-limiter/test` (edge-runtime); TerenDesk: vitest 5.1.1 |
| **Config file** | `/Users/smatov/GitLab/CalYo/vitest.config.ts` (`include: convex/**/*.test.ts`), `/Users/smatov/GitLab/TerenDesk/vitest.config.ts` |
| **Quick run command** | `npx vitest run <файлы тестов, принадлежащие плану> && npm run check:doctorGate` (CalYo); `npx tsc --noEmit` — только если план единственный в волне в своём репозитории, иначе на границе волны (см. «Per wave merge») |
| **Full suite command** | CalYo: `npx vitest run && npm run check:doctorGate && npm run check:doctorApi && node scripts/checks/observerGate.check.mjs && npx tsc --noEmit && npx eslint .`; TerenDesk: `npx vitest run && npx tsc --noEmit && npx eslint . && npm run build` |
| **Estimated runtime** | ~60 секунд |

---

## Sampling Rate

- **After every task commit:** quick run command
- **After every plan wave:** «Per wave merge» (ниже), затем full suite command обоих репозиториев
- **Before `/gsd:verify-work`:** full suite зелёный; ручной UAT (см. ниже)
- **Max feedback latency:** 60 секунд

---

## Per wave merge

Волны с несколькими планами в одном репозитории выполняются параллельно и делят рабочее дерево CalYo и общий dev-деплоймент Convex (им пользуется тестировщик). Поэтому:

- `<automated>` каждого плана в такой волне запускает только `npx vitest run <конкретные файлы этого плана>`, статические проверки (`check:doctorGate`, `observerGate.check.mjs` — только чтение) и `npx eslint <файлы плана>`.
- Каталожные прогоны (`npx vitest run convex/doctor/connect`, `convex/connect`, `convex/observers`), полный `npx vitest run`, глобальный `npx tsc --noEmit` и `npx convex dev --once` (кодогенерация `convex/_generated` + деплой на общий dev) выполняются ОДИН раз на границе волны, после того как ВСЕ планы волны завершены: `cd /Users/smatov/GitLab/CalYo && npx convex dev --once && npx tsc --noEmit && npx vitest run && npm run check:doctorGate && node scripts/checks/observerGate.check.mjs`.
- `npx convex dev --once` внутри плана разрешён только плану, единственному в своей волне в CalYo, и 81-13.

| Волна | Планы CalYo (параллельно) | Планы TerenDesk | Глобальные команды внутри плана |
|-------|---------------------------|-----------------|---------------------------------|
| 1 | 81-01, 81-02 | — | нет, только на границе волны |
| 2 | 81-03, 81-05 | — | нет, только на границе волны |
| 3 | 81-04, 81-06, 81-07 | — | нет, только на границе волны |
| 4 | 81-08, 81-09 | 81-11 (единственный в TerenDesk: `tsc`/`vitest` TerenDesk допустимы; `check:doctorApi` в CalYo — только чтение) | CalYo — только на границе волны |
| 5 | 81-10 (единственный в CalYo: полный `vitest`, `tsc` допустимы) | 81-12 (единственный в TerenDesk) | да, в пределах своего репозитория |
| 6 | 81-13 | — | да, включая `npx convex dev --once` |

**Исключение для `check:doctorApi`:** `npm run check:doctorApi` ожидаемо КРАСНЫЙ после волн 2 и 3 (новые публичные функции `doctor/connect/*` из 81-05, 81-06, 81-07 появляются раньше манифеста TerenDesk, который обновляет 81-11). Начиная с волны 4 (после 81-11) он обязан быть зелёным; full suite на границах волн 2 и 3 выполняется без `check:doctorApi`, начиная с волны 4 — с ним.

---

## Per-Task Verification Map

Заполняется планировщиком по таблице «Phase Requirements -> Test Map» из `81-RESEARCH.md`. Каждая задача плана обязана иметь `<automated>` команду или зависеть от задачи Wave 0.

| Req | Behavior | Test Type | Automated Command | File Exists | Status |
|-----|----------|-----------|-------------------|-------------|--------|
| INVITE-01 | лимит нового номера (20/сутки), верный/неверный/истёкший/заблокированный код, BOLA, отсутствие номера и кода в БД и аудите | unit (convex-test) | `npx vitest run convex/doctor/connect` | ✅ `convex/doctor/connect/{startPhone,sendCode,confirmPhone,gate}.test.ts`, `convex/connect/pii.test.ts` | ✅ green (авто); ручной UAT ожидает |
| INVITE-02 | сопоставление при входе по подтверждённому номеру; «призрак» (неподтверждённый users) не матчится; срок 30 дней | unit | `npx vitest run convex/connect` | ✅ `convex/connect/{claimByPhone,expirePhoneConnections}.test.ts`, `convex/doctor/connect/matchExisting.test.ts` | ✅ green (авто); ручной UAT ожидает |
| INVITE-03 | путь Б: нейтральные ответы, лимиты `observerCode*`; характеризационные тесты `redeemCode` до рефакторинга | unit | `npx vitest run convex/observers/redeemCode.test.ts convex/doctor/connect/redeemPatientCode.test.ts` | ✅ `convex/observers/redeemCode.test.ts`, `convex/doctor/connect/redeemPatientCode.test.ts` | ✅ green (авто); ручной UAT ожидает |
| INVITE-04 | список только своих строк, маска, отмена, очистка номера при accept/decline/expire/cancel | unit | `npx vitest run convex/doctor/connect convex/connect` | ✅ `convex/doctor/connect/list.test.ts`, `convex/connect/lifecycle.test.ts` | ✅ green (авто); ручной UAT ожидает |
| INVITE-05 | ни один путь не создаёт `active`; нет `throw` после списания лимитов (статически); R1–R8; манифест TerenDesk | unit + static | `npm run check:doctorGate && npm run check:doctorApi && node scripts/checks/observerGate.check.mjs` | ✅ (расширить) | ✅ green (авто); ручной UAT ожидает |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] `convex/observers/redeemCode.test.ts` — характеризация до выноса ядра в общий `requestObservation`
- [x] `convex/test.fixtures.ts` — фикстура `seedPhonePatient(t, phone, { verified })`
- [x] тесты `convex/doctor/connect/*.test.ts` и `convex/connect/*.test.ts` по таблице выше (заглушки)
- [x] чистые модули `normalizePhone`/`phoneMask`: `scripts/checks/phone.check.mjs` (по образцу `phoneCountries.check.mjs`) или `include` для `lib/**/*.test.ts` в `vitest.config.ts`
- [x] обновить `scripts/checks/observerGate.check.mjs` и `doctorGate.check.mjs` под новую структуру файлов
- [x] новых пакетов для тестов не требуется

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Реальная отправка WhatsApp-кода врачом, повторная отправка с `CustomCode` в 10-минутном окне | INVITE-01 | Поведение Twilio не документировано, нужен реальный номер | в TerenDesk на dev ввести свой номер, получить код, повторить отправку, ввести код |
| Вход пациента по номеру → запрос «Врач · Клиника» → push | INVITE-02, INVITE-05 | Нужно приложение и реальное устройство | зарегистрировать подключение по номеру, поставить приложение/войти по номеру, проверить запрос и push |
| Вход пациента через Google/Apple не ломается (регрессия), код из приложения (путь Б) | INVITE-03 | Приложение на устройстве | ввести код пациента в TerenDesk, проверить `pending` в приложении |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** автоматическая часть подписана 2026-11-26 (CalYo: vitest 234/234, tsc, eslint, check:doctorGate/doctorApi/observerGate/doctorData; TerenDesk: vitest 57/57, tsc, lint, build). Ручной UAT (Manual-Only Verifications) — pending, ждёт подтверждения пользователя.

---

## Гэп-закрытие 81-14…81-21 (81-22)

| Пункт ревью / угроза | План | Тест или проверка | Статус |
|----------------------|------|-------------------|--------|
| T-81-02-07, T-81-05-08 (ключ лимитера `connectPhoneSend`) | 81-20 | `phoneLimiterKey` = `connectHmacHex("phone", e164)` (`codeHash.ts:30`); в `codeHash.ts` нет `crypto.subtle.digest`; `startPhone` отказывает при `phoneKey === null` до `rateLimiter.check` (`startPhone.ts:40-51`) | ✅ |
| T-81-10-04 (стойкость ключа) | 81-20 | `convex/connect/pii.test.ts`: формат 64 hex, не равен SHA-256 от `connect:E164`, зависит от секрета; проверено мутацией (возврат SHA-256 роняет тест) | ✅ |
| WR-02 / WR-03 (`hashConnectCode`, `phoneLimiterKey` без секрета) | 81-15, 81-20 | `connectHmac.test.ts`, `sendCode/startPhone/confirmPhone.test.ts`; fail closed без секрета | ✅ |
| Ключ `observerCodeGuess` с открытым кодом | 81-21 | `observerGuessKey` в обоих путях, перекрёстный лимит 5+1; 6 новых тестов | ✅ |
| WR-01 (гонка отправок) | 81-16 | поле `sendGeneration`, игнор устаревшего поколения | ✅ (ветка `catch` с повтором `sent` проверена только чтением кода: в convex-test нечем уронить мутацию) |
| WR-04 (врач отозван за 30 дней) | 81-17 | `claimByPhone.test.ts`, `matchExisting.test.ts` | ✅ |
| WR-05 (`deleteUser` не чистит `phoneConnections`) | 81-17 | `convex/users/deleteUser.test.ts` | ✅ |
| WR-07 (таймаут Twilio) | 81-18, 81-20 | `twilioWhatsApp.test.ts` (14 999 / 15 000 мс), сквозной тест в `sendCode.test.ts` | ✅ |
| WR-08 (ввод кода во время отправки) | 81-16, 81-19 | сервер: `code_sending` до лимита; UI: `codeBlocked`; `connectErrors.test.ts` | ✅ (ручная проверка поведения в браузере: шаг 3 UAT 81-22) |

Автоматическая часть 2026-11-26: CalYo — vitest 272/272, tsc, `eslint .`, `check:doctorGate`, `check:doctorApi`, `observerGate`, `doctorData`; TerenDesk — vitest 58/58, tsc, lint, build.
