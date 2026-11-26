# Phase 82: TerenDesk — список пациентов и карточка пациента - Research

**Researched:** 2026-11-27
**Domain:** Convex-бэкенд (CalYo, шлюз врача) + Next.js 16 кабинет (TerenDesk, соседний репозиторий `/Users/smatov/GitLab/TerenDesk`)
**Confidence:** MEDIUM-HIGH (код прочитан напрямую; лимиты Convex и версии графиков частично [ASSUMED])

## Summary

Фаза строится поверх готового шлюза `convex/doctor/gateway.ts`: чтение данных пациента = `verifiedDoctorMutation` + `accessPatient` (R5), вызывается из Server Action TerenDesk. Функций чтения данных пациента для врача нет вообще. Нужно написать с нуля: (1) общий чистый модуль светофора, (2) мутацию списка, (3) мутацию карточки (профиль, графики, питание), (4) CRUD заметок (новая таблица), (5) дедуп аудита, (6) клиентский опрос и графики в TerenDesk. Существующие `convex/observers/*` (мобильный наблюдатель) использовать как образец выборок (`dailyAggregates` по ключам дней в поясе пациента), но не как код для переиспользования: они query с `assertObserverAccess`, который бросает исключение, а шлюз врача обязан возвращать `{ok:false, code}` значением.

Критичные находки для планирования: (a) текущий `accessPatient` пишет `accessLogs` на каждый вызов без дедупа, значит D-02 требует правки шлюза; (b) в `accessLogs` обязателен `patientId`, поэтому событие «открыл список» (D-03) нельзя положить туда, оно идёт в `auditEvents` с новым литералом; (c) в UI-SPEC нет источника «цели шагов» (в `profiles` нет цели по шагам); (d) пороги светофора в UI-SPEC содержат неоднозначности на границах и в диапазонах (см. «Пороги: что нужно утвердить»); (e) сырые показания глюкозы (CGM) могут превысить лимиты чтения мутации, особенно в списке по многим пациентам; (f) Server Actions в Next.js выполняются последовательно на клиенте, опрос может задержать сохранение заметки.

**Primary recommendation:** Один общий чистый модуль `lib/doctor/trafficLight.ts` (без зависимостей от convex) + три-четыре `verifiedDoctorMutation` (`patients/list`, `patients/get`, `notes/*`), дедуп аудита внутри шлюза (новый helper рядом с `accessPatient`), агрегатные данные (`dailyAggregates`) для периодов 30/90 дней, сырые показания только для 7 дней и для светофора; в TerenDesk один клиентский хук опроса `usePolling` поверх Server Action.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Свежие данные карточки и списка приходят опросом той же шлюзовой мутации через Server Action раз в 30–60 секунд. Решение 80/D-14 и D-15 сохраняется: всё чтение идёт через шлюз и сервер Next.js, браузер с Convex напрямую не разговаривает, реактивных query на сайте нет. Критерий 5 выполняется в виде задержки до минуты.
- **D-02:** Запись аудита от чтения данных пациента дедуплицируется: не чаще 1 раза в 15 минут на тройку (врач, пациент, раздел), по образцу 79/D-06. Опрос не должен засорять `accessLogs`.
- **D-03:** Открытие списка пациентов пишет одну запись «открыл список» на врача (событие без перечисления пациентов, с числом видимых строк). Запись тоже не чаще 1 раза в 15 минут, не на каждый опрос. Пациенту в журнале ничего не показывается (79/D-08).
- **D-04:** Фото блюд врачу не показываются. Сервер никогда не отдаёт врачу `photoStorageId` или ссылку на файл (на уровне функций шлюза); проверяется тестом по аналогии с `pii.test.ts` из фазы 81. Согласие на фото уходит в отложенные идеи. Правок мобильного приложения в этой фазе нет.
- **D-05:** Лента питания: блюдо + КБЖУ по приёмам пищи и по дням, без построчных ингредиентов (`mealItems` не раскрываются). Показывать название, время, приём пищи, вес/порцию, калории и БЖУ на блюдо, итог за день и норму дня из целей пациента. Источники: `meals`, `dailyAggregates`.
- **D-06:** Статусы: «в норме», «внимание», «критично», «нет данных N дней». Пороги по глюкозе и давлению — фиксированные общепринятые константы в коде, одинаковые для всех. Конкретные числа предлагает исследователь/планировщик, пользователь утверждает до исполнения (клинное решение). Логика статуса — одна чистая функция, пригодная для алертов фазы 83.
- **D-07:** «Нет данных» = нет ни одной записи (еда, глюкоза, давление, вес, шаги) за последние 3 дня. N = 3.
- **D-08:** Окно оценки значений — последние 24 часа, худший статус побеждает (критично > внимание > в норме). Если за 24 часа замеров нет, но записи за 3 дня есть, то статус по имеющимся данным («в норме», если нечего оценить). Если за 3 дня записей нет — «нет данных» (перекрывает давний «критично»).
- **D-09:** Заметки видят врачи той же клиники с активной связью с этим пациентом. Редактирует и удаляет только автор.
- **D-10:** При отзыве связи заметки скрываются, но не удаляются; при восстановлении снова видны. Заметки удаляются вместе с аккаунтом пациента (добавить в `convex/users/deleteUser.ts`). В аудите только id и тип события, без текста заметок (ASVS V7).

### Claude's Discretion
- Интервал опроса 30–60 с, пауза в скрытой вкладке, обработка ошибок опроса.
- Поиск по списку, сортировка (по умолчанию «критичные сверху»), пустое состояние, пагинация.
- Периоды графиков, вид и библиотека графиков.
- Состав блока «профиль и цели».
- Длина и формат заметок, судьба заметок удалённого врача-автора, вид аудита для чтения заметок.
- Расположение списка активных пациентов относительно `/patients`.

### Deferred Ideas (OUT OF SCOPE)
- Согласие пациента на показ фото блюд врачу.
- Реактивные подписки браузера врача (настоящий realtime).
- Пороги светофора, настраиваемые врачом или зависящие от типа пациента.
- Экран пациента «кто смотрел мои данные».
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DPAT-01 | Список пациентов врача с поиском и статусом | Мутация `doctor/patients/list` (все `active` связи врача, статус на сервере чистой функцией), поиск на клиенте (UI-SPEC), опрос 45 с, дедуп аудита списка |
| DPAT-02 | Карточка: профиль, цели, графики глюкозы, давления, веса, шагов за период | Мутация `doctor/patients/get` (профиль `profiles.data` + `targets`, ряды из `dailyAggregates` и сырых показаний), shadcn chart/recharts |
| DPAT-03 | Лента питания с КБЖУ; фото только с разрешения (изменено: фото не показываются никогда) | Белый список полей `meals` (без `photoStorageId`, `mealItems`), итоги из `dailyAggregates`; тест на отсутствие фото в ответе. **Требуется правка REQUIREMENTS.md и ROADMAP.md** |
| DPAT-04 | Заметки врача к пациенту | Новая таблица `doctorNotes`, мутации create/update/delete/list через шлюз, очистка в `deleteUser` через `purgeUserRows` |
</phase_requirements>

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Авторизация, BOLA, согласие | API/Backend (Convex шлюз) | — | Актор из сессии, `hasActiveObserverLink`, R5 |
| Расчёт светофора | API/Backend (общий чистый модуль) | Frontend Server (только отображение) | Расчёты на сервере (established pattern); модуль переиспользуется фазой 83 |
| Аудит чтения + дедуп | API/Backend | — | `accessLogs`/`auditEvents` пишет только шлюз |
| Опрос данных (45 с) | Browser (таймер) | Frontend Server (Server Action) -> Convex | D-01: браузер Convex не вызывает |
| Графики | Browser (recharts) | — | Рисуются из JSON от Server Action |
| Поиск/сортировка/пагинация списка | Browser | — | UI-SPEC: клиентская фильтрация по загруженному списку |
| Заметки (CRUD) | API/Backend | Frontend Server (Server Actions) | Автор и клиника проверяются на сервере |
| Роутинг `/patients/[id]` | Frontend Server (RSC) | — | Первая загрузка через `callMutation` на сервере |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| convex (CalYo) | уже в проекте | Таблицы, мутации | Существующий стек [VERIFIED: codebase] |
| convex-helpers customFunctions | уже в проекте | Билдеры шлюза | Через `convex/doctor/gateway.ts` [VERIFIED: codebase] |
| @convex-dev/rate-limiter | уже в проекте | Лимитеры | `convex/rateLimit.ts` [VERIFIED: codebase] |
| Next.js 16.4.6 / React 19.3.0 (TerenDesk) | уже в проекте | Server Actions, RSC | `package.json` TerenDesk [VERIFIED: codebase] |
| shadcn `chart` + `recharts` | recharts 3.11.1 (npm, modified 2026-11-23) | Графики | Решение UI-SPEC; `chart` — официальный блок shadcn [CITED: ui.shadcn.com/docs/components/chart] |
| vitest + convex-test (`makeTest`) | уже в проекте | Тесты | `convex/test.setup.ts` [VERIFIED: codebase] |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| sonner, alert-dialog, table, select, skeleton, tabs | уже в TerenDesk | UI | Уже в `components/ui` [VERIFIED: codebase] |
| shadcn: textarea, progress, badge(есть), chart, toggle-group | добавить `npx shadcn@latest add chart textarea progress toggle-group` | UI | Нет в `components/ui` (есть: alert-dialog, alert, badge, button, card, dialog, dropdown-menu, input-otp, input, label, select, separator, skeleton, sonner, table, tabs) [VERIFIED: ls] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Опрос через Server Action | Route Handler (GET) + SWR | Server Actions исполняются на клиенте последовательно (очередь), опрос может задержать «Сохранить заметку» на время одного запроса; Route Handler не ставится в очередь. Но D-01 прямо говорит «Server Action»; оставить Server Action, учесть задержку (см. Pitfall 5) |
| Сырые показания для 90 дней | `dailyAggregates` | Агрегаты дёшевы и ограничены (≤90 строк); сырые данные CGM огромны |

**Installation (TerenDesk):**
```bash
cd /Users/smatov/GitLab/TerenDesk
npx shadcn@latest add chart textarea progress toggle-group
```

**Version verification:** `npm view recharts version` -> 3.11.1, peerDeps включают React ^19 [VERIFIED: npm registry]. Пакет ставится только как зависимость официального блока shadcn `chart`, а не напрямую по имени из поиска.

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | slopcheck | Disposition |
|---------|----------|-----|-----------|-------------|-----------|-------------|
| recharts | npm | много лет | очень высокие [ASSUMED] | github.com/recharts/recharts | не запускался (установка slopcheck была отклонена окружением) | `[ASSUMED]` — планировщик ставит `checkpoint:human-verify` перед установкой, либо подтверждает пользователь. Основание доверия: зависимость официального блока shadcn chart, у пакета есть source repo, `scripts.postinstall` пуст [VERIFIED: npm view] |

**Packages removed due to slopcheck [SLOP] verdict:** none (проверка не выполнялась)
**Packages flagged as suspicious [SUS]:** none

Других новых внешних пакетов фаза не требует. Бэкенд (CalYo) без новых зависимостей.

## Architecture Patterns

### System Architecture Diagram

```
Браузер врача (TerenDesk)
  /patients  ──(setInterval 45с, пауза при hidden)──┐
  /patients/[id] ──(опрос 45с + смена периода)──────┤
  заметки: сохранить/изменить/удалить ──────────────┤
                                                    v
        Next.js Server Actions (app/actions/patients.ts)
        - zod-валидация id/period/text
        - callMutation(api.patients.*), токен из httpOnly cookie
        - маппинг {ok:false, code} -> redirect | текст | "not_found"
                                                    v
        Convex: convex/doctor/patients/*  (verifiedDoctorMutation)
        1. resolveGate (сессия, TOTP, verified, clinic)
        2. [карточка] await accessPatient(...)  <- BOLA + accessLogs (+дедуп 15 мин)
           [список] выбор active-связей врача -> по каждой строка статуса
        3. чтение: profiles, dailyAggregates, glucose/BP/weight/movement/meals
        4. lib/doctor/trafficLight.ts (чистая функция, общая с фазой 83)
        5. белый список полей -> ответ значением {ok:true,...} | {ok:false,code}
                                                    v
        Таблицы: observerLinks, profiles, dailyAggregates, meals, glucoseReadings,
        bloodPressureReadings, weightEntries, movementData, doctorNotes(новая),
        accessLogs (карточка), auditEvents (открытие списка, операции с заметками)
```

### Recommended Project Structure

CalYo:
```
lib/doctor/trafficLight.ts        # чистый модуль: константы порогов + computePatientStatus (без convex)
lib/doctor/trafficLight.test.ts
convex/doctor/patients/list.ts            # verifiedDoctorMutation
convex/doctor/patients/get.ts             # verifiedDoctorMutation (карточка; параметр period)
convex/doctor/patients/utils/*.ts         # выборки: statusInputs, seriesBuilder, mealFeed (не публичные: без export default билдера -> R2 требует export default!)
convex/doctor/notes/{list|create|update|remove}.ts
convex/tables/doctorNotes.ts
```
Внимание R2: `doctorGate.check.mjs` требует `export default <builder>(...)` в КАЖДОМ `.ts` файле под `convex/doctor/**` (кроме тестов с двумя точками в имени). Хелперы поэтому класть вне `convex/doctor/**` (например `convex/utils/doctor/*.ts`) или в `lib/doctor/*`. [VERIFIED: scripts/checks/doctorGate.check.mjs]

TerenDesk:
```
app/(cabinet)/patients/page.tsx             # расширить (не ломая PendingList/ConnectWizard)
app/(cabinet)/patients/[id]/page.tsx        # карточка
app/actions/patients.ts                     # "use server": list/get/notes
components/patients/{PatientList,PatientRow,StatusBadge,PatientCard,ChartTile,MealFeed,Notes}.tsx
lib/usePolling.ts                           # хук: интервал, visibilitychange, backoff, не сбрасывает состояние
lib/convexApi.ts + convexApi.manifest.json  # добавить ссылки и функции
```

### Pattern 1: Чтение карточки через шлюз (R5)
**What:** `verifiedDoctorMutation`, `await accessPatient(...)` раньше первого `ctx.db`, отказ значением.
**Example:**
```typescript
// Образец: convex/doctor/connect/*, gateway.ts. Источник: код проекта.
export default verifiedDoctorMutation({
  name: "doctor/patients/get",
  args: { patientId: v.id("users"), periodDays: v.union(v.literal(7), v.literal(30), v.literal(90)) },
  handler: async (ctx, args) => {
    const access = await accessPatient(ctx, ctx.gate, args.patientId, "history");
    if (!access.ok) return access;               // { ok:false, code:"no_active_link" }
    // ... чтение, статус, белый список полей
    return { ok: true as const, /* ... */ };
  },
});
```
Секция аудита: карточка читает несколько разделов (meals, glucose, bloodPressure, steps, weight). Нужен вызов дедуп-хелпера для каждой использованной секции, а `accessPatient` вызывается один раз как BOLA-ворота (см. Pitfall 1).

### Pattern 2: Дедуп аудита внутри шлюза
Переиспользовать `shouldLogAccess`/`ACCESS_LOG_THROTTLE_MS` из `lib/observers/accessLog.ts`, индекс `byObserverIdAndPatientIdAndSectionAndAccessedAt` (образец: `convex/observers/logAccess.ts`). Правило: `outcome: "denied"` писать всегда или со своим дедупом (иначе перебор id не виден), `granted` не чаще 1/15 мин на тройку. Реализовать как расширение `accessPatient(ctx, gate, patientId, sections[])` (одна проверка связи, цикл по секциям). R6 запрещает `ctx.db.delete/patch/replace` в файлах, где есть `accessLogs`; только insert.

### Pattern 3: Событие «открыл список»
`accessLogs.patientId` обязателен, значит D-03 идёт в `auditEvents`: новый литерал `patient_list_viewed` в `auditEventValidator`, `meta.rows?: v.optional(v.number())` (число видимых строк; поле meta строго типизировано, добавить явно). Дедуп 15 минут по `byActorUserIdAndAt` (desc, `take` несколько последних, проверить event) либо новый индекс `byActorUserIdAndEventAndAt`. `writeAudit` из шлюза экспортируется; R4: после `writeAudit(` до `return` нет `throw`.

### Pattern 4: Заметки
Таблица `doctorNotes`: `patientId`, `authorUserId`, `clinicId` (клиника автора на момент создания), `text`, `createdAt`, `updatedAt?`; индекс `byPatientIdAndCreatedAt`, `byAuthorUserId`. Каждая операция: `verifiedDoctorMutation`, `accessPatient` (активная связь автора/читателя с пациентом, D-10), затем проверка `note.clinicId === ctx.gate.doctor.clinicId`; update/delete дополнительно `note.authorUserId === ctx.gate.userId`, иначе `{ok:false, code:"not_author"}`. Чужой/отсутствующий id заметки: один нейтральный код `not_found`. Лимит 2000 символов и непустота проверяются на сервере (UI-SPEC, плюс trim). Аудит: события `note_created/updated/deleted` с `targetUserId` = пациент, без текста.
Очистка: добавить target `"doctorNotesAsPatient"` в `convex/users/purgeUserRows.ts` и `purgeTargets` в `deleteUser.ts` (тот же батч-паттерн, что `accessLogs`) [VERIFIED: codebase].

### Pattern 5: Опрос в браузере
Хук `usePolling`: `setTimeout`-цепочка (не `setInterval`), следующий запуск после ответа (учитывает последовательность Server Actions), пауза на `document.hidden`, немедленный запрос на `visibilitychange`, backoff после 3 ошибок до 120 с (UI-SPEC), состояние списка/поиска/страницы/фокуса не сбрасывается (данные в `useState`, не `router.refresh()`; `router.refresh` перерисовал бы RSC и мог сбросить клиентское состояние). Server Action опроса не должен вызывать `revalidatePath`.

### Anti-Patterns to Avoid
- **`...doc` / spread документа `meals`** в ответе: утечёт `photoStorageId`. Только явный белый список полей.
- **Аудит на каждый опрос** без дедупа.
- **`throw` после списания лимита/записи аудита** (R4/R9): откатит запись.
- **Принимать `observerId`/`doctorId` аргументом** (R3).
- **Считать светофор в браузере** или дублировать пороги в TerenDesk: статус приходит с сервера готовым (`status`, `reason`-код), TerenDesk только форматирует русский текст.
- **Хелперы в `convex/doctor/**` без `export default`** (R2).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Графики с осями, подсказками, зонами | Свой SVG | shadcn `chart` (recharts): `ReferenceArea` для нормальной зоны, `ReferenceLine` для цели | Клавиатурная доступность `accessibilityLayer` у recharts |
| Дедуп 15 минут | Новый механизм | `shouldLogAccess` + индекс `byObserverIdAndPatientIdAndSectionAndAccessedAt` | Уже решено в 79/D-06 |
| Пояс пациента, границы дней | Своя арифметика | `resolveUserTimezone`, `localDateKey` (`lib/aggregates/dayKey`), `localDayBoundaries` | Сдвиги поясов, формат `YYYY-MM-DD` |
| Проверка активной связи | Свой запрос | `hasActiveObserverLink` (внутри `accessPatient`), `isActiveLink` | Дубликаты пары, статусы |
| Лимиты запросов | Счётчик в таблице | `rateLimiter` (`convex/rateLimit.ts`), без `throws:true` | R9 |
| Очистка при удалении аккаунта | Цикл в мутации | `purgeBatch` + `purgeUserRows` | Лимит транзакции (Pitfall 6 фазы 79) |
| Конвертация глюкозы | Разные коэффициенты | Один множитель 18.018 (или 18) в модуле светофора; пороги задавать в мг/дл и ммоль/л согласованно | Расхождения на границах |

**Key insight:** вся «безопасность» этой фазы уже существует как статические проверки (`doctorGate.check.mjs`, `doctorApiContract.check.mjs`); новые файлы обязаны их проходить, значит часть дизайна определяется ими (R2, R3, R5, R6).

## Runtime State Inventory

Не применимо (greenfield, не rename/migration). Но схемные изменения требуют: (1) новая таблица `doctorNotes` в `convex/schema.ts`, (2) расширение `auditEventValidator`/`auditMetaValidator`, (3) расширение `accessSectionValidator` при добавлении секций (синхронно с `ACCESS_SECTIONS` в `lib/observers/accessLog.ts`, проверяет `doctorData.check.mjs`), (4) манифест TerenDesk. Старые записи остаются валидными, т.к. новые поля optional; новые литералы union только расширяют.

## Common Pitfalls

### Pitfall 1: `accessPatient` пишет accessLogs на каждый вызов
**What goes wrong:** опрос раз в 45 с = ~1900 записей в сутки на открытую вкладку на секцию.
**How to avoid:** дедуп внутри шлюза (Pattern 2). Для карточки писать секции, реально отданные в ответе (meals, glucose, bloodPressure, steps, weight, плюс profile/notes если вводятся новые секции). `denied` не дедуплицировать либо дедуплицировать отдельно; тест: два вызова подряд -> одна granted-запись; вызов через 15 мин -> вторая.
**Warning signs:** рост `accessLogs` в тестовом деплое при открытой вкладке.

### Pitfall 2: Объём чтения сырых показаний (CGM)
**What goes wrong:** глюкоза из HealthKit/Health Connect может приходить раз в 5 минут (~288 строк/сутки). Список из 100 пациентов за одно чтение «24 часа сырых данных» = ~29 000 документов; лимит чтения мутации Convex порядка 16 384 документов / 8 MiB [ASSUMED — проверить в docs.convex.dev/production/state/limits].
**How to avoid:** для списка читать по каждому пациенту ограниченно (`take` последних N, N выбрать так, чтобы покрыть окно с запасом, но суммарно < лимита) либо ограничить число пациентов в одном вызове; для графика 30/90 дней использовать `dailyAggregates` (min/avg/max глюкозы за день), сырые точки только для 7 дней с потолком (`take`) и/или даунсэмплингом на сервере. Чистая функция светофора принимает массив значений, источник данных подменяем.
**Wave 0:** замер на фикстуре «CGM 288/сутки × 100 пациентов» в convex-test.

### Pitfall 3: `normalizeId` против R5
`accessPatient` обязан быть раньше первого `ctx.db`. Принимать `patientId: v.id("users")`; для некорректных id Convex бросит ошибку валидации ещё до шлюза, Server Action должен поймать её и отдать «Пациент не найден». Не использовать `v.string()` + `ctx.db.normalizeId` перед воротами (нарушит R5).

### Pitfall 4: Различие «Доступ закрыт» и «Пациент не найден»
Шлюз отдаёт один код `no_active_link` для обоих. UI-SPEC требует разные экраны: решать на клиенте: первая загрузка + `no_active_link` -> «Пациент не найден» (нейтрально); опрос уже открытой карточки -> «Доступ закрыт». Серверных различий не вводить (утечка факта связи).

### Pitfall 5: Последовательные Server Actions
Next.js ставит Server Actions в очередь на клиенте [CITED: node_modules/next/dist/docs/01-app/02-guides/server-actions.md «Sequential dispatch on the client»; backend-for-frontend.md: «Server Actions are queued. Using them for data fetching introduces sequential execution»]. Следствие: пока выполняется опрос, «Сохранить заметку» ждёт. При таймауте опроса сохранение стоит в очереди. Минимизировать: опрос лёгкий, одна мутация на экран, следующий опрос планировать после ответа. Альтернатива (отступление от D-01, только по решению пользователя): Route Handler. В Next 16 перед кодом сверяться с `node_modules/next/dist/docs` (AGENTS.md TerenDesk).

### Pitfall 6: «Нет данных» и пассивные шаги
D-07 учитывает шаги как запись. У пациента с часами `movementData` пишется каждый день автоматически, и «нет данных» не сработает даже при полном отсутствии ручных замеров. Решение принято (D-07); отметить в UI-SPEC/плане: считать только `steps > 0`? (оставить на утверждение; по умолчанию любая строка `movementData`).

### Pitfall 7: Время приёма пищи и тип приёма
`meals.eatenAt` optional (для старых строк использовать `_creationTime`; найти `getMealTime` в `convex/tables/meals.ts`/`convex/migrations.ts`). Тип приёма (Завтрак/Обед/Ужин/Перекус) в БД не хранится; в приложении слоты `breakfast|lunch|dinner|other` с часами `MEAL_SLOTS` (`lib/meals/mealSlots.ts`). Выводить тип по локальному часу приёма в поясе пациента, «Перекус» = всё вне окон слотов; правила окон утвердить (иначе разные результаты в приложении и на сайте). Учитывать только `status: "done"` (не `deleted`, `error`, `pending`, `processing`).

### Pitfall 8: Дедуп и оптимистичные конфликты
Параллельные опросы одной вкладки/нескольких вкладок читают и пишут один индексный диапазон `accessLogs` — возможны OCC-повторы Convex; это нормально (мутации повторяются автоматически), но не делать дополнительных write-ов, когда запись не нужна (пустая транзакция не конфликтует).

### Pitfall 9: Имя пациента в списке
`users.name ?? email ?? phone` используется в мобильных функциях (`resolveDisplayName`). Для врача по умолчанию не выводить телефон/почту как имя (PII из 81-SECURITY: номер не светить). Рекомендация: `name`, иначе нейтральная подпись («Без имени» + короткий суффикс id); утвердить у пользователя при планировании.

## Пороги светофора: что нужно утвердить (PLANNING DEPENDENCY, не изобретать значения)

Предложенные числа в 82-UI-SPEC.md не утверждены пользователем (Approval: pending). Планировщик не должен менять числа; он должен включить в план checkpoint:human-verify «утвердить пороги» ДО задачи, реализующей константы, и вынести константы в один файл. Что нужно прояснить у пользователя (это формальные дефекты в таблице, а не альтернативные пороги):

1. **Граница глюкозы сверху.** Таблица: критично `> 13,9` / `> 250`, внимание `10,0–13,9` / `180–250`. Правило «граница относится к более тяжёлому статусу» из того же раздела дало бы `13,9` -> критично и `250` -> критично, а таблица оставляет их «внимание». Нужно выбрать одно.
2. **Зазоры в ммоль/л.** Диапазоны `3,0–3,8` и `3,9–9,9` оставляют непокрытые значения вроде 3,85 и 9,95. Нужны непрерывные полуоткрытые интервалы (например нижняя граница нормы 3,9 включительно; верхняя 10,0 исключительно) либо округление до одного знака до сравнения. Конвертация ммоль/л <-> мг/дл (54/3,0; 70/3,9; 180/10,0; 250/13,9) совпадает лишь приближённо; выбрать каноническую единицу сравнения (рекомендация: мг/дл, ммоль/л пересчитывается).
3. **Диастолическое < 60 = «критично»**, при том что систолическое 90–99 = «внимание», а 100 = «в норме». Давление 105/55 даёт «критично». Подтвердить, что это намеренно.
4. **Нет порога для систолического 100–139 при диастолическом 90+** (покрыт правилом «худший из двух», подтвердить), а диастолическое 60–89 «в норме».
5. **Контекст замера глюкозы** (`fasting`/`afterMeal` и т.д. есть в `glucoseReadings.context`) игнорируется в первой версии (UI-SPEC). Подтвердить.
6. **Одно значение критично** в 24 часа достаточно (D-08, worst wins) — без подтверждения повторным замером.
7. **Вес и шаги** в светофоре не участвуют (по CONTEXT: значения только глюкозы и давления).

Реализация: `lib/doctor/trafficLight.ts` экспортирует константы и `computePatientStatus({ now, glucose24h, bp24h, lastRecordAt })` -> `{ status, reasons, noDataDays? }`; без импортов convex/react; детерминирована (время аргументом); юнит-тесты на каждую границу (включая «ровно 180»).

## Code Examples

### Чистая функция светофора (контракт, не пороги)
```typescript
// lib/doctor/trafficLight.ts — каркас; ЧИСЛА берутся из утверждённой таблицы 82-UI-SPEC.
export type Status = "ok" | "warning" | "critical" | "no_data";
export const NO_DATA_DAYS = 3;                    // D-07
export const EVAL_WINDOW_MS = 24 * 60 * 60_000;   // D-08
const ORDER = { ok: 0, warning: 1, critical: 2 } as const;
export function worst(a: keyof typeof ORDER, b: keyof typeof ORDER) {
  return ORDER[a] >= ORDER[b] ? a : b;
}
// computePatientStatus: если lastRecordAt === undefined || now - lastRecordAt >= NO_DATA_DAYS * DAY -> no_data
// иначе worst по всем значениям в окне 24 ч; пустое окно -> "ok" (причина "nothing_to_evaluate")
```

### Выбор активных пациентов врача
```typescript
// Образец: convex/observers/getObservedPatients.ts (pickEffectiveLink, isActiveLink)
const links = await ctx.db.query("observerLinks")
  .withIndex("byObserverId", (q) => q.eq("observerId", ctx.gate.userId)).collect();
// группировать по patientId, оставить пары с isActiveLink; в ответ patientId, displayName, статус, последние значения
```
Важно: в списке не применять `accessPatient` на каждую строку (запишет N записей); BOLA обеспечивает выборка по `observerId = ctx.gate.userId` + `isActiveLink`. Аудит списка = одно событие D-03. Аудит по пациентам в списке не нужен (по D-03).

### Тест «фото не утекают» (по образцу `convex/connect/pii.test.ts`)
```typescript
// Засеять meals с photoStorageId и mealItems; вызвать get; сериализовать ответ и аудит
const json = JSON.stringify(response);
expect(json).not.toContain(String(photoStorageId));
expect(json).not.toMatch(/photoStorageId|storage|mealItems/i);
```

## State of the Art

| Old Approach | Current Approach | Impact |
|--------------|------------------|--------|
| `useChart` ручной recharts | shadcn `chart` (ChartContainer, ChartTooltip) | Единый стиль, токены из CSS variables |
| Реактивные подписки Convex | Опрос мутации через Server Action | D-01/80-D-15: аудит и шлюз на каждом чтении |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Лимит чтения мутации Convex ~16 384 документов / 8 MiB | Pitfall 2 | Другой лимит изменит стратегию выборки списка; проверить в docs.convex.dev limits |
| A2 | Скорость CGM-импорта до 288 записей/сутки возможна в проде | Pitfall 2 | Если импорт реже, сложный даунсэмплинг не нужен |
| A3 | recharts надёжен (популярный пакет), slopcheck не выполнялся | Package Legitimacy | Низкий; planner ставит human-verify |
| A4 | Правила определения «Перекус» по часам слотов | Pitfall 7 | Расхождение типа приёма с приложением |
| A5 | Шаги >0 как «запись» для D-07 | Pitfall 6 | «Нет данных» не срабатывает у владельцев часов |
| A6 | Нет цели по шагам в схеме (подтверждено grep по `profiles`/`lib`), UI-SPEC требует пунктир цели и «норму шагов» | Open Questions | Нужен источник или убрать элемент |
| A7 | Судьба заметок удалённого врача: оставлять, автор «бывший сотрудник» | Pattern 4 | Влияет на copy и очистку в `deleteUser` |

## Open Questions (RESOLVED)

1. **Пороги светофора (блокер для исполнения).** См. раздел выше; пользователь утверждает до исполнения. В плане: wave 0/первая задача `checkpoint:human-verify` на таблицу порогов; константы в одном файле.
   RESOLVED: checkpoint:human-verify первой задачей плана 82-01, константы в `lib/doctor/trafficLight.ts`.
2. **Цель по шагам.** `profiles.targets` содержит только калории/белки/жиры/углеводы; цели шагов нет. UI-SPEC требует пунктир «цель шагов» и «шаги» в нормах дня. Варианты: не показывать цель и норму шагов (рекомендуется), либо утвердить константу. Не придумывать самостоятельно.
   RESOLVED: решение пользователя при планировании — константа `STEPS_GOAL_PER_DAY = 8000` (план 82-03).
3. **Лимит запросов чтения врачом.** UI-SPEC ссылается на «лимит запросов из 80», но лимитера на чтение пациента нет (в `rateLimit.ts` нет `doctorRead`). Нужно решение: добавить лимитер (ключ `doctorUserId`, окно минута, rate ≥ ожидаемого опроса с запасом на несколько вкладок; без `throws:true`, без `throw` после списания, R9) или не вводить. Рекомендация: ввести мягкий лимит от runaway-опроса.
   RESOLVED: решение пользователя — лимитер не вводить, только аудит с дедупом 15 мин (планы 82-05, 82-09).
4. **Сводка 24 ч в списке для больших врачей.** Нужен ли потолок числа пациентов в списке (UI-SPEC: «загружаются все активные»). Связано с Pitfall 2; задать верхний потолок (например 500 строк, `truncated` как в `listPending`).
   RESOLVED: потолок списка и бюджет чтений заданы в планах 82-07 и 82-11.
5. **URL `/patients/[id]`.** UI-SPEC: «идентификатор связи/пациента». Рекомендация: `patientId` (Id users); связь не раскрывать.
   RESOLVED: `patientId`, связь не раскрывается (план 82-14).
6. **Имя пациента** (Pitfall 9) и **секции аудита** для профиля и заметок: добавить `profile`/`notes` в `accessSectionValidator` и `ACCESS_SECTIONS` либо относить профиль к `history`. Рекомендация: добавить `notes`, профиль относить к `history`.
   RESOLVED: имя — `users.name`, иначе «Пациент №N» (82-03); секция аудита `notes` добавлена в 82-02.
7. **Расположение:** `/patients` расширяется (UI-SPEC уже решил).
   RESOLVED: `/patients` расширяется (планы 82-11, 82-14).
8. **Обновить ROADMAP.md и REQUIREMENTS.md** (DPAT-03: «фото только с разрешения» -> «фото не показываются»; критерий 5: опрос) — требование CONTEXT на этапе планирования.
   RESOLVED: задача 3 плана 82-01.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node/npm | Оба репозитория | ✓ | npm работает | — |
| TerenDesk repo | UI-план | ✓ | `/Users/smatov/GitLab/TerenDesk`, Next 16.4.6 | — |
| recharts | Графики | ✗ (не установлен в node_modules) | 3.11.1 в registry | Установить через `shadcn add chart` |
| slopcheck | Аудит пакетов | ✗ (установка отклонена окружением) | — | `[ASSUMED]` + human-verify |
| Convex dev deployment | Деплой функций | не проверялось | — | convex-test для проверки без деплоя |

**Cross-repo:** публичные функции из `convex/doctor/**` обязаны попасть в `/Users/smatov/GitLab/TerenDesk/lib/convexApi.manifest.json`, иначе `npm run check:doctorApi` падает (при наличии TerenDesk рядом).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | vitest (оба репо), convex-test через `makeTest` (`convex/test.setup.ts`), фикстуры `convex/test.fixtures.ts` (`seedDoctorAccount`, `seedPatientLink`, `seedAppUser`, `asSession`) |
| Config file | `/Users/smatov/GitLab/CalYo/vitest.config.ts`, `/Users/smatov/GitLab/TerenDesk/vitest.config.ts` |
| Quick run command | `npx vitest run convex/doctor/patients lib/doctor` (CalYo); `npx vitest run lib` (TerenDesk) |
| Full suite command | `npm test` + `npm run check:doctorGate` + `npm run check:doctorApi` + `node scripts/checks/doctorData.check.mjs` (CalYo); `npm test && npm run lint` (TerenDesk) |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| DPAT-01 | Статус светофора на каждой границе, worst wins, окно 24 ч, no_data 3 дня | unit | `npx vitest run lib/doctor/trafficLight.test.ts` | ❌ Wave 0 |
| DPAT-01 | Список: только active-связи этого врача; pending/revoked/чужие не попадают | convex-test | `npx vitest run convex/doctor/patients/list.test.ts` | ❌ Wave 0 |
| DPAT-01 | Дедуп аудита списка 15 мин (1 событие, без id пациентов) | convex-test | то же | ❌ Wave 0 |
| DPAT-02 | Карточка: BOLA (чужой/неактивный -> `no_active_link`), ряды за 7/30/90, пояс пациента | convex-test | `npx vitest run convex/doctor/patients/get.test.ts` | ❌ Wave 0 |
| DPAT-02 | Дедуп accessLogs: серия вызовов -> 1 запись на секцию; denied пишется | convex-test | `convex/doctor/patients/audit.test.ts` | ❌ Wave 0 |
| DPAT-03 | В ответе и аудите нет `photoStorageId`/ссылок/`mealItems`; только `done` блюда | convex-test (pii-стиль) | `convex/doctor/patients/noPhoto.test.ts` | ❌ Wave 0 |
| DPAT-04 | Заметки: видны врачам той же клиники с активной связью; другая клиника не видит; автор-only edit/delete; отзыв связи скрывает; возврат показывает; аудит без текста | convex-test | `convex/doctor/notes/notes.test.ts` | ❌ Wave 0 |
| DPAT-04 | `deleteUser` пациента удаляет заметки | convex-test | `convex/users/deleteUser.test.ts` (расширить) | проверить наличие |
| Все | R2/R3/R5/R6 соблюдены новыми файлами | static | `npm run check:doctorGate` | ✅ |
| Все | Манифест TerenDesk совпадает | static | `npm run check:doctorApi` | ✅ (нужно обновить манифест) |
| UI | Поведение `usePolling` (пауза hidden, backoff, не сбрасывает состояние) | unit (TerenDesk) | `npx vitest run lib/usePolling.test.ts` | ❌ Wave 0 (логику вынести в чистую функцию расписания, чтобы тестировать без DOM) |
| UI | Графики, доступность, адаптив | manual-only | визуальная проверка, обоснование: нет e2e-инфраструктуры в TerenDesk | — |

### Sampling Rate
- **Per task commit:** quick run по затронутому каталогу
- **Per wave merge:** full suite обоих репо + `check:*`
- **Phase gate:** всё зелёное, `tsc` и `eslint` чистые (по памяти проекта чисты на 2026-11-04)

### Wave 0 Gaps
- [ ] `lib/doctor/trafficLight.test.ts` — DPAT-01 (требует утверждённых порогов)
- [ ] фикстуры: пациент с данными (glucose/BP/weight/movement/meals с `photoStorageId`) в `convex/test.fixtures.ts`
- [ ] `convex/doctor/patients/*.test.ts`, `convex/doctor/notes/*.test.ts`
- [ ] тест нагрузки CGM (Pitfall 2)
- [ ] TerenDesk: `lib/pollingSchedule.test.ts`

## Security Domain

### Applicable ASVS Categories (level 1, enforcement включён)

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | да (уже есть) | Шлюз: сессия + TOTP + verified; новые функции только через `verifiedDoctorMutation` |
| V3 Session Management | да (уже есть) | `doctorSessions`; не менять |
| V4 Access Control | **да, ключевое** | BOLA: `accessPatient` / `isActiveLink`; клиника автора для заметок; автор-only edit/delete; нейтральные ответы |
| V5 Input Validation | да | Convex validators (`v.id`, union периода) + проверка длины/trim заметок на сервере + zod в Server Actions |
| V6 Cryptography | нет | — |
| V7 Logging | да | `accessLogs`/`auditEvents`: только id и типы, без значений, текста заметок, числа не из медданных кроме `rows` |
| V8 Data Protection | да | Белый список полей, нет фото/ингредиентов, удаление заметок с аккаунтом |

### Known Threat Patterns

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| IDOR/BOLA: врач подставляет чужой `patientId` | Elevation | `accessPatient` первым (R5); отказ значением; denied в журнал |
| Чтение/правка заметок чужой клиники или чужого автора | Tampering/Info disclosure | Проверка `clinicId`, `authorUserId` на сервере; единый `not_found` |
| Утечка фото/файлов через spread документа | Info disclosure | Явный белый список; тест D-04 |
| Раздувание журнала опросом | DoS (хранилище) | Дедуп 15 минут (D-02/D-03) |
| Runaway опрос/перебор id | DoS | Мягкий лимитер чтения (Open Q 3), без `throw` после списания |
| XSS через текст заметки | Tampering | React экранирует; `white-space: pre-wrap`, никакого `dangerouslySetInnerHTML` |
| Текст заметки в аудите/логах | Info disclosure | В аудит только событие и `targetUserId`; `logError` без текста |
| Доступ после отзыва связи | Elevation | Проверка активной связи при каждом чтении, в том числе опроса и заметок (D-10) |

## Project Constraints (from CLAUDE.md)
- Отвечать пользователю на русском языке (интерфейс TerenDesk тоже только русский по UI-SPEC).
- Из памяти проекта: фиксы через GSD; замечания тестера приоритетнее бэклога аудита.
- Из 81-SECURITY: нет `active` без согласия; номер/код не в аудите; нет `throw` после списания лимита (R9) — не ослаблять.
- TerenDesk AGENTS.md: Next.js 16 с breaking changes — перед написанием кода сверяться с `node_modules/next/dist/docs/`.
- Project skills: `.claude/skills`, `.agents/skills` в CalYo отсутствуют.

## Sources

### Primary (HIGH confidence)
- Код CalYo: `convex/doctor/gateway.ts`, `convex/tables/{accessLogs,auditEvents,dailyAggregates,glucoseReadings,bloodPressureReadings,weightEntries,meals,movementData,profiles,observerLinks}.ts`, `convex/observers/{logAccess,getPatientHistory,getObservedPatients}.ts`, `convex/utils/observerAuth.ts`, `convex/users/{deleteUser,purgeUserRows}.ts`, `scripts/checks/doctorGate.check.mjs`, `lib/observers/accessLog.ts`, `convex/rateLimit.ts`, `convex/connect/pii.test.ts`
- Код TerenDesk: `lib/convexApi.ts`, `lib/convexApi.manifest.json`, `lib/convexServer.ts`, `app/(cabinet)/patients/page.tsx`, `app/actions/connect.ts`, `components/ui/*`, `package.json`, `AGENTS.md`
- Next.js docs в `node_modules/next/dist/docs/01-app/02-guides/server-actions.md`, `backend-for-frontend.md`, `07-mutating-data.md` (последовательная диспетчеризация Server Actions)
- npm registry: `recharts` 3.11.1, peerDeps React 19, source repo recharts/recharts

### Secondary (MEDIUM confidence)
- ui.shadcn.com chart (по ссылке из UI-SPEC; в этой сессии не открывался заново)

### Tertiary (LOW confidence)
- Лимиты чтения мутации Convex (A1), поведение CGM-импорта (A2)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — в основном существующий код; единственная новая зависимость recharts через shadcn (slopcheck не запускался)
- Architecture: HIGH — прямо вытекает из шлюза и статических правил R1–R9
- Pitfalls: MEDIUM — объём CGM и лимиты Convex не измерены
- Пороги светофора: не оценивались клинически; ждут утверждения пользователя

**Research date:** 2026-11-27
**Valid until:** 2026-12-27 (стабильный код); повторно проверить версии recharts/Next при установке
