# Phase 79: Данные для врача: вес, давление, аудит - Context

**Gathered:** 2026-11-22
**Status:** Ready for planning

<domain>
## Phase Boundary

Приложение и сервер хранят данные, без которых аналитика врача некорректна: история веса (`weightEntries`), время измерения давления (`recordedAt`), журнал доступа наблюдателей и предрассчитанные дневные агрегаты (питание, глюкоза, давление, шаги).

Вне фазы: экран «Кто смотрел мои данные» для пациента (только запись журнала), сайт и вход врача (Фаза 80), список пациентов и карточка врача (Фаза 82), права по категориям данных.

</domain>

<decisions>
## Implementation Decisions

### История веса (DDATA-01)
- **D-01:** Новая таблица `weightEntries` (userId, weight, recordedAt) — источник истины по истории. `profiles.weight` остаётся кэшем последнего значения (для расчёта целей и обратной совместимости) и обновляется в той же мутации, что и вставка записи.
- **D-02:** Бэкфилл существующих пользователей: одна запись из `profiles.weight`, время = `weightUpdatedAt`, если пусто — `_creationTime` профиля (как уже решено в плане 69-07). Миграция через `@convex-dev/migrations`.
- **D-03:** График веса в приложении строится по `weightEntries`, а не по одному числу.

### Давление (DDATA-02)
- **D-04:** В форме ввода поле даты/времени со значением «сейчас»; можно изменить на прошлое вручную; будущее время запрещено. Запись задним числом попадает в правильный локальный день.
- **D-05:** Миграция в два шага, как в Фазе 78: шаг 1 — `recordedAt` optional, миграция из `_creationTime`, новый клиент пишет поле, индекс `byUserIdAndRecordedAt`; шаг 2 — поле обязательное после миграции на prod. Старые версии приложения не ломаются.

### Журнал доступа (DDATA-03)
- **D-06:** Клиент наблюдателя вызывает отдельную мутацию `logAccess` (query остаются реактивными). Запись не чаще 1 раза в 15 минут на тройку (наблюдатель, пациент, раздел). Не абсолютная гарантия — принято для первой версии. Серверное логирование на каждое чтение (вариант 2) отложено на будущее для сайта врача.
- **D-07:** Поля записи: кто (observerId), чьи данные (patientId), раздел (еда, глюкоза, давление, шаги и т.д.), время. `logAccess` проверяет `assertObserverAccess`.
- **D-08:** Журнал в этой фазе только пишется; экран для пациента не делаем.
- **D-09:** Хранение бессрочно, записи удаляются вместе с аккаунтом (добавить в `convex/users/deleteUser.ts`, пациента и наблюдателя).

### Дневные агрегаты (DDATA-04)
- **D-10:** Агрегат за локальный день (питание, глюкоза, давление, шаги) пересчитывается через отложенную задачу (scheduler) с дебаунсом: запись ставит «пересчитать день», пересчёт всегда из исходных данных. Допустима задержка в секунды. Правки/удаления тоже ставят пересчёт.

### Claude's Discretion
- Точный состав полей агрегатов, формат ключа дня и часовой пояс (по аналогии с `localDayBoundaries`), способ дебаунса, бэкфилл истории агрегатов, форма и тексты UI ввода времени давления, индексы.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Требования и роадмап
- `.planning/REQUIREMENTS.md` — DDATA-01…DDATA-04
- `.planning/ROADMAP.md` — Phase 79, Success Criteria 1–4, раздел TerenDesk

### Предыдущая фаза
- `.planning/phases/78-confirmed-observation/78-CONTEXT.md` — двухшаговая миграция, `assertObserverAccess`, `@convex-dev/migrations`

### Код
- `convex/tables/bloodPressureReadings.ts`, `convex/bloodPressure/*` — давление без recordedAt
- `convex/tables/profiles.ts` — `weight`, `weightUpdatedAt`
- `convex/tables/glucoseReadings.ts`, `convex/tables/movementData.ts`, `convex/tables/meals.ts` — источники агрегатов
- `convex/utils/observerAuth.ts` — единственный шлюз чтения наблюдателя
- `convex/observers/getPatientToday.ts`, `getPatientHistory.ts` — чтение на лету, кандидаты на агрегаты
- `convex/utils/localDayBoundaries.ts` — границы локального дня
- `convex/migrations.ts`, `convex/crons.ts`, `convex/users/deleteUser.ts`
- `scripts/checks/` — образец verify-скриптов

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `@convex-dev/migrations` и `convex/migrations.ts` — миграции D-02, D-05.
- `localDayBoundaries`, `computeStreakFromMealTimes` — работа с локальным днём.
- `glucoseReadings` уже имеет `recordedAt` и индекс `byUserIdAndRecordedAt` — образец для давления.

### Established Patterns
- Observer-функции начинаются с `assertObserverAccess`; ошибки через `logError`; тексты на русском; темы через `useThemedStyles`.

### Integration Points
- Все мутации записи еды, глюкозы, давления, шагов, веса ставят пересчёт агрегата.
- `deleteUser` чистит новые таблицы.

</code_context>

<specifics>
## Specific Ideas

Журнал доступа нужен для доверия пациента и юридической защиты клиники (152-ФЗ); в Фазе 80 все серверные функции врача обязаны писать аудит.

</specifics>

<deferred>
## Deferred Ideas

- Экран «Кто смотрел мои данные» для пациента.
- Серверное логирование на каждое чтение (мутация вместо query) для сайта врача.

</deferred>

---

*Phase: 79-doctor-data*
*Context gathered: 2026-11-22*
