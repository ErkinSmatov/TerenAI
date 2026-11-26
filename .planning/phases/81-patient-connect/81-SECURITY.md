---
phase: 81
slug: patient-connect
status: open
threats_open: 3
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
| T-81-02-07 | Info Disclosure | номер в ключе лимитера | mitigate | Открытый E.164 в ключе нет (codeHash.ts:34-36, startPhone.ts:42), НО SHA-256 без секрета перебирается (WR-02): мера псевдонимизирует, не защищает | OPEN |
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
| T-81-05-08 | Info Disclosure | номер в ключе лимитера | mitigate | Тот же дефект, что T-81-02-07: codeHash.ts:34-36 неподсоленный SHA-256 | OPEN |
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
| T-81-10-04 | Info Disclosure | E.164 в ключе connectPhoneSend | mitigate | pii.test.ts:131-135 проверяет ключ == phoneLimiterKey, но сам ключ — неподсоленный SHA-256 (WR-02) | OPEN |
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

Все три относятся к одному дефекту (ревью WR-02). Критичность средняя, порог block_on: high не достигнут, поэтому фазу формально не блокируют, но заявленная мера не закрывает угрозу по существу.

| Threat ID | Что заявлено | Что найдено | Файлы |
|-----------|--------------|-------------|-------|
| T-81-02-07, T-81-05-08, T-81-10-04 | «Открытый номер ключом быть не может», ключ SHA-256 hex от `connect:+E.164` | `phoneLimiterKey` = `sha256Hex("connect:" + e164)` без секрета (convex/connect/utils/codeHash.ts:34-36). Пространство E.164 для 11 стран мало (около 10^10 на код страны), поэтому по строкам таблицы rateLimits (хранятся бессрочно) номера восстанавливаются перебором. Формально открытого номера нет, фактически это псевдонимизация. pii.test.ts проверяет только отсутствие подстрок номера и равенство ключа функции, а не стойкость | convex/connect/utils/codeHash.ts, convex/rateLimit.ts:94-101, convex/doctor/connect/startPhone.ts:42, convex/connect/pii.test.ts:131-135 |

Рекомендованное закрытие: HMAC-SHA-256 с серверным секретом из env (`CONNECT_HASH_SECRET`) для `phoneLimiterKey` (и для `hashConnectCode`, см. R-02), либо принять риск явным решением владельца.

---

## Предупреждения (не блокируют, вне реестра)

| ID | Источник | Суть | Связь с реестром |
|----|----------|------|------------------|
| W-01 | WR-03 | `hashConnectCode` = SHA-256(connectionId:code) без секрета, 10^6 вариантов, перебор за миллисекунды при утечке строки | T-81-02-06 (принят, R-02) |
| W-02 | WR-05 | convex/users/deleteUser.ts не затрагивает phoneConnections: полный номер третьего лица живёт до 30 дней после удаления врача, строки пациента висят до крона. Нарушает право на удаление данных, хотя срок ограничен кроном | T-81-09-01 (меру считаю закрытой по заявленному объёму: конвертация, отмена, истечение) |
| W-03 | WR-04 | claimByPhone/convertConnection не перепроверяют статус врача (verified) за 30 дней ожидания: отозванный врач может создать запрос | Вне реестра (T-81-04-01 покрывает только отображение имени и OBS-02) |
| W-04 | WR-01 | Гонка повторных sendCode: устаревший applySendResult стирает codeHash действующего кода (целостность, не обход проверки) | Вне реестра |
| W-05 | WR-07 | fetch Twilio без таймаута | T-81-12-03 косвенно |
| W-06 | WR-08, IN-01..05 | UX и согласованность, на безопасность не влияют | Вне реестра |

## Неучтённые флаги (unregistered_flag)

Разделы Threat Flags в 13 SUMMARY: новых поверхностей не заявлено (81-02..81-13 "нет новых поверхностей"). Неучтённых флагов нет.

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

---

## Sign-Off

- [x] Все угрозы имеют disposition (mitigate / accept / transfer)
- [x] Принятые риски внесены в журнал
- [ ] `threats_open: 0` подтверждён (открыто 3: T-81-02-07, T-81-05-08, T-81-10-04)
- [ ] `status: verified` установлен

**Approval:** pending (3 открытые угрозы, одна причина: неподсоленный SHA-256 в ключе лимитера)
