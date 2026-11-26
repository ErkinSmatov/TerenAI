---
phase: 81
slug: patient-connect
status: verified
threats_open: 0
asvs_level: 1
block_on: high
created: 2026-11-26
---

# Фаза 81 — Безопасность

> Контракт безопасности фазы: реестр угроз, журнал принятых рисков, аудит-трейл.
> Все пути относительно /Users/smatov/GitLab/CalYo, если не указано иное. TD = /Users/smatov/GitLab/TerenDesk.

---

## Границы доверия

| Граница | Описание | Данные |
|---------|----------|--------|
| Врач (TerenDesk) -> Server Actions -> Convex | Ввод номера и кодов врачом, актор берётся только из сессии | E.164 пациента, 5/6-значные коды |
| Convex -> Twilio Verify | Отправка кода в WhatsApp | E.164, код (только в памяти действия) |
| Пациент -> вход (convex/auth.ts) | Хук сопоставления после подтверждения номера | Подтверждённый номер, userId |
| Convex -> таблицы (phoneConnections, rate-limiter, auditEvents, _scheduled_functions) | Хранение PII и производных | Номер (временно), codeHash, маска, id |
| Convex -> push пациенту | Текст на экране блокировки | Нейтральный текст без имени врача |

---

## Реестр угроз

Проверено по коду; disposition взят из блоков `<threat_model>` 13 планов (всего 69: 62 mitigate, 7 accept).

| Threat ID | Категория | Компонент | Disposition | Подтверждение в коде | Статус |
|-----------|-----------|-----------|-------------|----------------------|--------|
| T-81-01-01 | Spoofing | normalizePhone | mitigate | lib/auth/normalizePhone.ts:41-58 (строгая nationalDigits, список PHONE_COUNTRIES, E164_PATTERN) | closed |
| T-81-01-02 | Info Disclosure | maskPhoneForDoctor | mitigate | lib/auth/phoneMask.ts:7-14 (код страны и последние 4 цифры) | closed |
| T-81-01-03 | Tampering | рефакторинг redeemCode | mitigate | convex/observers/redeemCode.test.ts, failureCharged в redeemCode.ts, observerGate.check.mjs (нет failure( после limit) | closed |
| T-81-01-04 | EoP | фикстуры | accept | См. журнал принятых рисков R-01 | closed |
| T-81-02-01 | DoS | лимиты WhatsApp | mitigate | convex/rateLimit.ts:89-107 (connectNewNumbers 20/сутки, connectPhoneSend 3/ч, connectGlobal 200/сутки); startPhone.ts:42-61 | closed |
| T-81-02-02 | DoS | бюджет входа | mitigate | startPhone.ts не вызывает otpSend/otpSendGlobal; лимитеры отдельны (rateLimit.ts:87-107) | closed |
| T-81-02-03 | Tampering | откат лимитов | mitigate | doctorGate.check.mjs:115-122 (R9 a/b); нет throw после limit( в startPhone/confirmPhone/redeemPatientCode | closed |
| T-81-02-04 | EoP | обход согласия | mitigate | doctorGate.check.mjs:124-131 (R9 c); consent.test.ts | closed |
| T-81-02-05 | Info Disclosure | аудит | mitigate | convex/tables/auditEvents.ts:33-41 (meta без номера и кода); writeAudit вызовы только с fn и id | closed |
| T-81-02-06 | Info Disclosure | codeHash при утечке базы | accept | См. журнал принятых рисков R-02 | closed |
| T-81-02-07 | Info Disclosure | номер в ключе лимитера | mitigate | Повторный аудит 2026-11-26: ключ = HMAC-SHA-256("phone:"+e164) с CONNECT_HASH_SECRET (connectHmac.ts:40-59, codeHash.ts:29-31); fail closed: нет секрета или короче 32 символов -> null (connectHmac.ts:22-29), startPhone.ts:40-44 отказ значением до check/limit; pii.test.ts:131-167 (формат HMAC, не старый SHA-256, зависит от секрета); connectHmac.test.ts:73-94 | closed |
| T-81-03-01 | EoP | requestObservation | mitigate | requestObservation.ts: resolveTransition("request"), insert status "pending"; observerGate.check.mjs:84-110 (writesActive) | closed |
| T-81-03-02 | Tampering | откат лимитов | mitigate | requestObservation.ts без throw (проверяет observerGate.check.mjs:86); redeemCode.ts failureCharged | closed |
| T-81-03-03 | DoS | спам запросами/push | mitigate | requestObservation.ts: MAX_PENDING_PER_PATIENT=20, shouldNotifyRequest (24 ч), isQuietHours, resolveTransition cooldown | closed |
| T-81-03-04 | Info Disclosure | причина отказа | mitigate | requestObservation.ts возвращает cooldown/cap; redeemPatientCode.ts:60-61 -> not_accepted | closed |
| T-81-04-01 | Spoofing | имя врача | mitigate | observerSummary.ts:41-47 (doctorName только при doctor !== null); requestObservation.ts:61-65; linkStatus.ts:156-165 (verified и непустая клиника) | closed |
| T-81-04-02 | Info Disclosure | текст push | mitigate | pushCatalog.ts:68-86 (OBS-01/OBS-02 без имени и клиники) | closed |
| T-81-04-03 | Tampering | цель push | mitigate | pushCatalog.ts:74,84 url "/app/(tabs)/maps"; components/notifications/NotificationsProvider.tsx:139 (белый список) | closed |
| T-81-05-01 | DoS | спам WhatsApp | mitigate | startPhone.ts: verifiedDoctorMutation, check всех лимитеров (42-52) до limit (53-61), reviewerPhone отклонён (:24-26) | closed |
| T-81-05-02 | Tampering | откат лимитов | mitigate | startPhone.ts возвращает { ok:false } без throw; doctorGate.check.mjs R9 | closed |
| T-81-05-03 | Info Disclosure | открытый код | mitigate | issueCode.ts:14-25 (в базу только hashConnectCode, код возвращается из runMutation); sendCode.ts args { connectionId }; pii.test.ts | closed |
| T-81-05-04 | Info Disclosure | номер в аудите/логах | mitigate | startPhone.ts:84 (meta только fn); sendCode.ts:25-28 maskPhone; twilioWhatsApp.ts:60-65,80 маскирование | closed |
| T-81-05-05 | EoP | BOLA getConnection | mitigate | getConnection.ts:18-21 (doctorUserId === gate.userId, иначе not_found); актор из gate | closed |
| T-81-05-06 | Spoofing | создание пользователя пациента | mitigate | В convex/doctor/connect/** нет signIn/createVerificationCode, не пишется users/authAccounts/authSessions | closed |
| T-81-05-07 | DoS | регрессия входа | mitigate | convex/WhatsAppOTP.ts:22-38 (otpSend/otpSendGlobal и fail(code) сохранены); UAT 81-13 шаг 5 | closed |
| T-81-05-08 | Info Disclosure | номер в ключе лимитера | mitigate | Дефект устранён (81-14..81-22): тот же HMAC-ключ phoneLimiterKey (codeHash.ts:29-31), используется в startPhone.ts:40; тест подмены секрета startPhone.test.ts:215 (пустой секрет -> rate_limited без списаний) | closed |
| T-81-06-01 | Info Disclosure | перебор 5-значного кода | mitigate | redeemPatientCode.ts:21-35 (observerCodeGlobal/Redeem/Guess, без throws, ok:false не откатывает), нейтральный not_found | closed |
| T-81-06-02 | EoP | BOLA cancel/listPending | mitigate | cancel.ts:20-22 (row.doctorUserId, иначе not_found); listPending.ts:25-27 индекс byDoctorUserId | closed |
| T-81-06-03 | Info Disclosure | номер в списке | mitigate | listPending.ts:50-56 (только phoneMasked); pii.test.ts | closed |
| T-81-06-04 | EoP | обход согласия | mitigate | redeemPatientCode.ts:45-62 только requestObservation; R9(c); consent.test.ts | closed |
| T-81-06-05 | EoP | публичные redeemCode/cancelRequest | accept | См. журнал принятых рисков R-03 | closed |
| T-81-06-06 | Repudiation | отмена без следа | mitigate | cancel.ts:47-52 (connect_cancelled), startPhone/confirmPhone/redeemPatientCode пишут connect_* | closed |
| T-81-07-01 | EoP | перебор 6-значного кода | mitigate | confirmPhone.ts:7,52-72 (attempts <= 5, затем codeHash удаляется), TTL 10 мин (issueCode.ts:7), connectCodeAttempt 30/ч (:37), connectPhoneSend 3/ч | closed |
| T-81-07-02 | Tampering | откат attempts | mitigate | confirmPhone.ts:66-76 patch и return без throw; R9(b) | closed |
| T-81-07-03 | EoP | BOLA по connectionId | mitigate | confirmPhone.ts:18-24,45-47 (own, иначе not_found без записи) | closed |
| T-81-07-04 | Spoofing | «призрак» | mitigate | findPatientByPhone.ts:20-45 (phoneVerificationTime, phoneVerified, провайдер whatsapp-otp/telegram-otp, не врач, не reviewer); matchExisting.test.ts | closed |
| T-81-07-05 | EoP | обход согласия | mitigate | confirmPhone.ts:98-103 только convertConnection -> requestObservation (pending) | closed |
| T-81-07-06 | Info Disclosure | номер/код в аудите/ответах | mitigate | confirmPhone.ts:88-93 аудит без номера; convertConnection.ts:29-38 phone удаляется | closed |
| T-81-07-07 | Info Disclosure | перечисление пациентов | accept | См. журнал принятых рисков R-04 | closed |
| T-81-08-01 | Spoofing | «призрак» при входе | mitigate | claimHook.ts:24-30 (type "verification", phoneVerified); claimByPhone.ts:27-28 (findPatientByPhone === userId) | closed |
| T-81-08-02 | DoS | сбой блокирует вход | mitigate | claimHook.ts:21-45 (индексное чтение, scheduler, try/catch); claimByPhone.ts отдельная транзакция с try/catch; auth.ts:150 | closed |
| T-81-08-03 | Info Disclosure | номер в args/логах | mitigate | claimHook.ts:38 args { userId }; claimByPhone.ts:42-47 аудит только с id | closed |
| T-81-08-04 | EoP | обход согласия при входе | mitigate | convertConnection.ts:19-23 через requestObservation; observerGate.check.mjs:112-120 | closed |
| T-81-08-05 | Tampering | дубли связей | mitigate | convertConnection.ts:29-36 phone удаляется; claimByPhone.ts:35-37 byPhone; ядро возвращает existing | closed |
| T-81-09-01 | Info Disclosure | длительное хранение номера | mitigate | convertConnection.ts:29-36 (phone undefined), expirePhoneConnections.ts:34-60 (30 дн. и 1 сутки), cancel.ts:44, lifecycle.ts:23-36, crons.ts:30-32. Остаточный пробел WR-05: deleteUser не чистит phoneConnections (хранение ограничено 30 днями кроном) | closed (см. W-02) |
| T-81-09-02 | Info Disclosure | маска после ответа | mitigate | lifecycle.ts:25-27 (resolved удаляет строку), 28-35 (expired только маска, 7 дн.) | closed |
| T-81-09-03 | Tampering | рассинхронизация | mitigate | Хуки closeConnectionsForLinks в respondToRequest.ts:42,60, cancelRequest.ts:44, expirePendingLinks.ts:26; страховка expirePhoneConnections.ts:44-56; listPending.ts:35-47 | closed |
| T-81-09-04 | EoP | регрессия согласия Фазы 78 | mitigate | Хуки вызываются после patchPairLinks; проверки ролей (link.patientId !== callerId и др.) сохранены, observerGate.check.mjs:32-36 | closed |
| T-81-09-05 | DoS | объём строк | mitigate | expirePhoneConnections.ts:6,18-65 (BATCH_SIZE 200, самоперепланирование, try/catch) | closed |
| T-81-10-01 | EoP | все doctor/connect функции | mitigate | convex/doctor/connect/gate.test.ts (матрица 6 функций x 6 акторов); builders verifiedDoctorMutation/doctorQuery, doctorGate.check.mjs | closed |
| T-81-10-02 | EoP | обход согласия | mitigate | convex/doctor/connect/consent.test.ts | closed |
| T-81-10-03 | Info Disclosure | PII в ответах/аудите/расписании | mitigate | convex/connect/pii.test.ts:105-134 | closed |
| T-81-10-04 | Info Disclosure | E.164 в ключе connectPhoneSend | mitigate | pii.test.ts:131-167: ключ == HMAC phoneLimiterKey, формат /^[0-9a-f]{64}$/, не равен старому SHA-256("connect:"+E164), меняется при смене секрета; секрет в репозитории только тестовый в vitest.config.ts:11 (test.env) | closed |
| T-81-10-05 | EoP | публичные redeemCode/cancelRequest | accept | См. журнал принятых рисков R-03 | closed |
| T-81-11-01 | Tampering | ввод номера и кодов | mitigate | TD lib/validation.ts:63-73, app/actions/connect.ts:62,102,117,129; сервер повторно нормализует (startPhone.ts:20-26) | closed |
| T-81-11-02 | Tampering | дрейф контракта | mitigate | TD lib/convexApi.manifest.json (23 функции), lib/convexApi.test.ts; CalYo package.json check:doctorApi; 81-13-SUMMARY: doctorApiContract OK | closed |
| T-81-11-03 | Info Disclosure | номер в ответах Server Actions | mitigate | TD app/actions/connect.ts:68-76,92-100 (только phoneMasked); нет console.* в connect.ts, components/patients, connectErrors.ts | closed |
| T-81-11-04 | Info Disclosure | различимые ответы | mitigate | TD lib/connectErrors.ts:30-50 (нейтральные not_found/not_accepted); redeemPatientCode.ts:57-62 | closed |
| T-81-11-05 | Spoofing | без 2FA/сессии | mitigate | TD connect.ts:25-37 redirect по routeForStage; шлюз Convex gateway.ts:60-96 | closed |
| T-81-12-01 | Info Disclosure | номер в разметке | mitigate | TD ConnectWizard.tsx:291 phoneMasked; listPending отдаёт только маску; phone в состоянии формы | closed |
| T-81-12-02 | EoP | неверифицированный врач | mitigate | TD app/(cabinet)/patients/page.tsx:17-23 (PendingScreen/RejectedScreen); gateway.ts:90 not_verified | closed |
| T-81-12-03 | DoS | частый опрос | mitigate | TD ConnectWizard.tsx:37-38,116-138 (1500 мс, 60 с, inFlight, timeout), :303 текст | closed |
| T-81-12-04 | Repudiation | случайная отмена | mitigate | TD PendingList.tsx:100-121 (AlertDialog); cancel.ts:47-52 аудит | closed |
| T-81-13-01 | EoP | брутфорс/обход согласия | mitigate | 81-13-SUMMARY: vitest 234/234, UAT шаги 3, 6, 8 approved | closed |
| T-81-13-02 | Info Disclosure | номер в кабинете/аудите/логах | mitigate | 81-13-SUMMARY: выгрузка dev после UAT, шаг 4 approved | closed |
| T-81-13-03 | DoS | расходы Twilio на UAT | accept | См. журнал принятых рисков R-05 | closed |
| T-81-13-04 | Spoofing | неподтверждённый номер | mitigate | 81-13-SUMMARY UAT шаг 5 approved; matchExisting.test.ts, findPatientByPhone.ts | closed |
| T-81-13-05 | EoP | публичные redeemCode/cancelRequest | accept | См. журнал принятых рисков R-03 | closed |
| T-81-13-06 | Tampering | дрейф контракта | mitigate | 81-13-SUMMARY: check:doctorApi в полном наборе, "doctorApiContract: OK" | closed |

*Status: open · closed*

---

## Открытые угрозы (OPEN)

Нет. T-81-02-07, T-81-05-08, T-81-10-04 закрыты гэп-планами 81-14..81-22 (повторный аудит 2026-11-26).

Доказательства:
- HMAC-SHA-256 с серверным секретом: convex/connect/utils/connectHmac.ts:21-59 (importKey raw, sign, ключ не кэшируется), домены "code", "phone", "guess".
- Fail closed: connectHmac.ts:22-29 (нет секрета или короче 32 -> null, лог без значения секрета); startPhone.ts:40-44, redeemPatientCode.ts:26-29, observers/redeemCode.ts:78-81, confirmPhone.ts:66-70, issueCode.ts:24-34 отказывают значением до списания лимитов и без throw.
- Секрет не утекает: grep CONNECT_HASH_SECRET по репозиторию (без .planning) даёт только чтение process.env в connectHmac.ts, комментарии, stubEnv в тестах и тестовое значение в vitest.config.ts:11. Значение боевого секрета не читалось (convex env get не выполнялся).
- Тесты: vitest convex/connect, convex/doctor/connect, deleteUser, redeemCode, twilioWhatsApp: 17 файлов, 185/185; doctorGate.check и observerGate.check: OK.

Операционное условие (не угроза кода): CONNECT_HASH_SECRET (не короче 32 символов) должен быть задан в prod и dev deployment, иначе подключение врача отвечает отказом (fail closed). Ротация секрета обнуляет действующие коды (10 мин) и сбрасывает счётчики лимитов по номеру; приемлемо.

---

## Предупреждения (повторный аудит 2026-11-26)

| ID | Источник | Суть | Статус | Доказательство |
|----|----------|------|--------|----------------|
| W-01 | WR-03 | codeHash без секрета | закрыто | codeHash.ts:10-15 HMAC домена "code"; R-02 (принят) остаётся, риск офлайн-перебора по дампу снят секретом |
| W-02 | WR-05 | deleteUser не чистил phoneConnections | закрыто | deleteUser.ts:116-151: (а) строки врача byDoctorUserId, (б) строки по linkId связей, (в) строки других врачей на подтверждённый номер владельца byPhone; без логов номера; deleteUser.test.ts |
| W-03 | WR-04 | convertConnection не проверял статус врача | закрыто | convertConnection.ts:19-33: doctors byUserId, требует verified, clinicId, clinicRole, иначе строка удаляется и возврат "unavailable" без запроса, push и аудита; тесты claimByPhone.test.ts, matchExisting.test.ts (врач rejected) |
| W-04 | WR-01 | гонка sendCode | закрыто | sendGeneration: startPhone.ts:63-86 инкремент; issueCode.ts:21 и applySendResult.ts:15 игнорируют устаревшее поколение; generation в args sendCode.ts (только id и число); sendCode.test.ts |
| W-05 | WR-07 | fetch Twilio без таймаута | закрыто | twilioWhatsApp.ts:7,44-46,56-59,117-119 AbortController 15 с, clearTimeout в finally, AbortError -> UNKNOWN; twilioWhatsApp.test.ts:110 |
| W-06 | WR-08, IN-01..05 | UX и согласованность | остаточное, вне реестра | WR-08 учтён (confirmPhone.ts:40-43 code_sending не тратит попытку и лимит); безопасность не затрагивает |
| W-07 | ключ observerCodeGuess | ключ лимитера содержал открытый код (WR-02, observerId:code) | закрыто | redeemPatientCode.ts:26-34 и observers/redeemCode.ts:78-92 используют observerGuessKey (HMAC "guess", connectHmac.ts:62-67); rateLimit.ts:24-26; redeemPatientCode.test.ts:244, redeemCode.test.ts:316 (fail closed) |

Остаточные: W-06 (UX). Инварианты гэп-кода проверены: `active` без согласия только через requestObservation (pending) в convertConnection.ts:35-53, redeemPatientCode.ts:45; номер и код не в аудите, args scheduler, ответах (pii.test.ts, sendCode.ts args { connectionId, generation }); throw в convex/doctor/connect/** после rateLimiter.limit отсутствует (grep: только комментарии), doctorGate.check OK.

## Неучтённые флаги (unregistered_flag)

Threat Flags в 81-02..81-13, 81-14 и 81-22: новых поверхностей не заявлено. В SUMMARY 81-15..81-21 раздела Threat Flags нет. Новой поверхностью гэп-кода является только env CONNECT_HASH_SECRET (операционная зависимость, отражена в разделе OPEN, привязана к T-81-02-07 и T-81-05-08). Неучтённых флагов нет.

---

## Журнал принятых рисков

| Risk ID | Threat Ref | Обоснование (из плана) | Принял | Дата |
|---------|------------|------------------------|--------|------|
| R-01 | T-81-01-04 | Файлы *.test.ts и test.fixtures.ts не экспортируют функции Convex (две точки в имени), в деплой не попадают | План 81-01 | 2026-11-26 |
| R-02 | T-81-02-06 | Код 6 цифр живёт 10 минут, хеш привязан к connectionId, после ввода или истечения хеш удаляется. Примечание аудитора: привязка к connectionId не мешает офлайн-перебору (W-01), риск ограничен окном 10 минут | План 81-02 | 2026-11-26 |
| R-03 | T-81-06-05, T-81-10-05, T-81-13-05 | Решение R-4: публичные observers/redeemCode и observers/cancelRequest остаются доступны web-врачу вне шлюза; не регрессия фазы, создают только pending/revoked, аудита connect_* для них нет; закрытие вне фазы. Подтверждено пользователем при UAT 2026-11-26 (81-13-SUMMARY, шаг R-4) | Пользователь (UAT 81-13) | 2026-11-26 |
| R-04 | T-81-07-07 | Ответ awaiting_patient/awaiting_install раскрывает факт регистрации номера только после подтверждения владения кодом, то есть с участием самого пациента | План 81-07 | 2026-11-26 |
| R-05 | T-81-13-03 | Несколько отправок на свои номера при UAT; лимиты connect* действуют и на dev | План 81-13 | 2026-11-26 |

Принятые риски не всплывают в последующих аудитах. Сверх перечисленных семи угроз (пять записей) рисков аудитор не принимал.

---

## Аудит-трейл

| Дата аудита | Угроз всего | Закрыто | Открыто | Выполнил |
|-------------|-------------|---------|---------|----------|
| 2026-11-26 | 69 | 66 | 3 | gsd-security-auditor (Claude) |

Состав: 62 mitigate (59 закрыто, 3 открыто), 7 accept (7 закрыто). Реализация не изменялась.

### Security Audit 2026-11-26 (после гэп-закрытия 81-14..81-22)

| Метрика | Значение |
|---------|----------|
| Threats found | 69 |
| Closed | 69 |
| Open | 0 |

Пересмотрены по коду три открытые угрозы (T-81-02-07, T-81-05-08, T-81-10-04): закрыты HMAC-SHA-256 с CONNECT_HASH_SECRET, fail closed. Остальные 66 не пересматривались, кроме проверки инвариантов гэп-кода (нет `active` без согласия, нет номера и кода в аудите, логах, args scheduler, ответах; нет throw после limit в convex/doctor/connect/**). Предупреждения W-01..W-05 и W-07 закрыты. Новых принятых рисков не добавлено. Реализация не изменялась. Прогон: vitest 185/185 (17 файлов), doctorGate и observerGate OK.

---

## Sign-Off

- [x] Все угрозы имеют disposition (mitigate / accept / transfer)
- [x] Принятые риски внесены в журнал
- [x] `threats_open: 0` подтверждён
- [x] `status: verified` установлен

**Approval:** verified 2026-11-26 (повторный аудит после гэп-закрытия). Условие деплоя: CONNECT_HASH_SECRET (>= 32 символов) задан в prod и dev.
