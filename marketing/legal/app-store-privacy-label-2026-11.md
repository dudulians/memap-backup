# App Store privacy label (App Privacy) — answers for 2.0, Nov 10 2026

Сверено с кодом приложения 10 ноября 2026 (ветка `design/aurora-ux`, метка `aurora/v119`): `src/lib/analytics.ts` (Mixpanel), `src/lib/sentry.ts` (Sentry), `src/lib/speech.ts` + `ios/App/App/AppDelegate.swift` (диктовка), `package.json` (плагины). Политика на сайте — `docs/PRIVACY_POLICY.html` (обновлена тем же днём, ещё не выложена).

Где менять: App Store Connect → MeMap → App Privacy → Edit.

## Do you or your third-party partners collect data from this app?
**Yes.**

## Data types to declare

| Data type (как в App Store Connect) | Что это у нас | Used for | Linked to the user? | Tracking? |
|---|---|---|---|---|
| **Usage Data → Product Interaction** | события Mixpanel: экраны, «вечер пройден», «открыта связь», «начата проверка», «сделан отчёт» | Analytics | **No** | **No** |
| **Location → Coarse Location** | Mixpanel определяет страну и город по IP (`ip: true`) | Analytics | **No** | **No** |
| **Identifiers → Device ID** | случайный id Mixpanel, создаётся на телефоне (не рекламный IDFA) | Analytics | **No** | **No** |
| **Usage Data → Advertising Data** — *с 2.0.2* | ответ Apple (AdServices), привела ли установку реклама Apple Ads: да/нет и id кампании, группы, ключевого слова (`install_source`, свойства `ad_*`) | Analytics | **No** | **No** |
| **Diagnostics → Crash Data** | отчёты Sentry о сбоях | App Functionality | **No** | **No** |
| **Diagnostics → Other Diagnostic Data** | ошибки без падения, модель телефона, версия системы (Sentry) | App Functionality | **No** | **No** |

## Не объявлять (не собираем мы)
- **Health & Fitness → Health**: с v122 (10 нояб. 2026, её «давай») в статистике нет названий тем, id советов и первого ответа — только счётчики и виды шагов. Острова (здоровье, любовь, работа…) — области жизни, не сведения о здоровье. Объявлять Health не нужно, **если в магазин уходит сборка с v122 или позже**.
- **Audio Data**: диктовка идёт через распознавание речи телефона (на устройстве, где можно; иначе Apple). Мы звук не получаем и не храним.
- **Health & Fitness → Fitness**, **Contacts**, **User Content** (вопросы, ответы, заметки остаются на телефоне), **Contact Info**, **Purchases**, **Financial**, **Browsing/Search History**, **Precise Location**, **Sensitive Info**: нет.
- Отчёт PDF, резервная копия и картинка «Мой мир» уходят только туда, куда человек сам отправит. Это не сбор данных разработчиком.

## Tracking
**No.** Данные не соединяются с данными других компаний и не используются для рекламы; IDFA не запрашиваем (поэтому окна App Tracking Transparency нет).

С 2.0.2 (7 дек. 2026, её «Да, добавляй»): новая установка в первую неделю спрашивает Apple через AdServices, была ли это реклама Apple Ads (`src/lib/attribution.ts`, `MeMapAttributionPlugin` в `AppDelegate.swift`). Это ответ самой Apple, без IDFA и без окна ATT, поэтому Tracking остаётся **No** (так же объявлено у Atlas 1.1.2). Добавить в App Privacy строку Advertising Data из таблицы выше **в тот же день, когда 2.0.2 уходит на проверку**, не раньше. Политику на сайте (обновлена 7 дек.) выложить на Netlify в день выхода 2.0.2.

## Meta SDK (с 9 дек. 2026, её «я все-таки хочу код для меты»)
В сборке с Meta SDK (FacebookCore 18.0.3, `MeMapMeta` в `AppDelegate.swift`, ключи в `Info.plist`) Meta получает: установка и открытие приложения (авто-события SDK), версия приложения, модель, язык и часовой пояс телефона, случайный anon_id SDK, IP. Не получает: IDFA (`FacebookAdvertiserIDCollectionEnabled` = false, окна ATT нет), названия и разметку экранов (`FBSDKAutoLogMetaDataEnabled`, `FBSDKAutoLogProductImprovementEnabled` = false), ничего о днях, вопросах, ответах, темах (своих событий в Meta не шлём).

Что поменять в App Privacy **в тот день, когда сборка с Meta SDK уходит на проверку**:
- **Usage Data → Product Interaction**: добавить цель **Third-Party Advertising** (к Analytics). Linked: No. Tracking: No.
- **Identifiers → Device ID**: добавить цель **Third-Party Advertising** (anon_id SDK). Linked: No. Tracking: No.
- **Location → Coarse Location**: добавить цель **Third-Party Advertising** (Meta видит IP). Linked: No. Tracking: No.
- **Tracking** остаётся **No**: IDFA не читаем, окна ATT нет; без разрешения Meta использует данные только в сводном виде (Aggregated Event Measurement). Риск: проверка Apple может спросить про 5.1.2, раз в приложении SDK рекламной сети. Ответ на этот случай: SDK работает с выключенным сбором рекламного id, без ATT, только авто-события установки и открытия. Если Apple не примет такой ответ, остаётся два пути: окно «Разрешить отслеживание» и Tracking: Yes, или убрать SDK.

## Что ещё проверить в Connect
- Privacy Policy URL: `https://memap-tracker.netlify.app/PRIVACY_POLICY.html`. Новый текст начнёт работать, когда папку `docs` снова перетащат на Netlify Drop.
- В описании версии/скринах не обещать «no analytics» или «nothing leaves your phone» — правда звучит так: «your answers and notes stay on your phone».
- Темы из статистики убраны в v122 (`door_selected`, `onboarding_questions`, `first_entry_logged`, `hero_logged`, `echo_shown`, `observe_tip_*`, свойство профиля `topic` снимается при запуске). Старые события в Mixpanel с темами остались — их можно скрыть в Mixpanel (Lexicon), это делает владелец аккаунта.
- Хранение: Mixpanel удаляет события через 2 года (проекты до 1 сент. 2025 — через 5 лет), https://docs.mixpanel.com/docs/privacy/gdpr-compliance; Sentry Developer (бесплатный) — ошибки 30 дней, https://docs.sentry.io/security-legal-pii/security/data-retention-periods. В политике написано «не позже чем через 5 лет» и «30 дней».
- Согласие: строка «Продолжая, ты соглашаешься с условиями и политикой» на первом экране (v122). Выключателя статистики в Настройках нет — её решение 10 нояб. 2026 («не надо, мне кажется»); в политике: «чтобы перестать отправлять, удалите приложение». Apple 5.1.1(ii) просит «easily accessible … way to withdraw consent» — это риск на проверке, если спросят.

## MeMap Plus (с 2.1.0, 26 дек. 2026)
Добавить в App Privacy в день отправки 2.1.0: **Purchases → Purchase History**, цель Analytics, Linked: No, Tracking: No. Mixpanel получает факт (бесплатный месяц или подписка начались, оплачены, отменены, закончились) и план, без цены. Meta о покупках не узнаёт: автоматическая запись событий её SDK выключена в v236 (Info.plist и `MeMapMeta` в `AppDelegate.swift`), установка и открытие отправляются вручную (`activateApp`). До v236 SDK сам отправлял бы каждую покупку с ценой: на стороне Meta для нашего приложения это включено (проверено 26 дек. 2026).
