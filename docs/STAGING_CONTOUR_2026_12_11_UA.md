# Coffeo: окремий тестовий контур

Стан на 11.12.2026. Тестова пара web/API працює через HTTPS з окремою PostgreSQL. Production `dev`, Render `coffeo-api`, Vercel Production і production Neon не змінені. Це не активація реального checkout.

## Що вже є

- API-кандидат: `LeoFom/fastify-prisma-app`, `codex/c3-5-order-history`, SHA `9f409ff8a645bd0c3310752602566df3e0208873`; [CI](https://github.com/LeoFom/fastify-prisma-app/actions/runs/48750244965) успішний.
- Web-кандидат: `LeoFom/coffee-shop`, `codex/c3-5-order-history-ui`, SHA `5d6a3d04908cbedb2599b216881a2f37a094c090`; [web CI](https://github.com/LeoFom/coffee-shop/actions/runs/48763184669) і [pair CI](https://github.com/LeoFom/coffee-shop/actions/runs/48763184748) успішні.
- Neon project `green-darkness-31168328`: окрема гілка `coffeo-staging-2026-12-11` (`br-spring-water-bgm833dp`) від production `br-dawn-violet-bgwsyhgj`. Після HTTPS E2E — 17 міграцій, 2 синтетичні користувачі (Customer і Admin), 1 товар, 1 замовлення. Production лишається на 8 міграціях і без цих записів.
- Render [`coffeo-api-staging`](https://coffeo-api-staging.onrender.com/health/ready), service `srv-dce12s67bikc73fs7hhg`, останній deploy `dep-dce1cl56e07s73amks00`: `live`, Free, Frankfurt, `autoDeploy=no`, API SHA вище.
- Vercel [тестова вітрина](https://coffeo-shop-4v8tdlrje-leofoms-projects.vercel.app/shop), deploy `dpl_CaFxad9SUAifxWDK9LwWzpuzdPG2`: `READY`, branch `codex/staging` від web SHA вище. `API_URL`, sensitive `INTERNAL_API_KEY` та `COFFEO_TEST_CHECKOUT_UI=1` мають scope тільки Preview цієї гілки. Загальні production env не змінювалися.

## Конфігурація та перевірки

Попередню відмову автоматичної перевірки на передачу секретів усунуто окремим явним дозволом власника. Згенеровані нові секрети знаходяться тільки в серверних env Render/Vercel; у Git і документі їх немає.

1. Render збирає `npm ci --include=dev && npm run build`, запускає `npm run db:deploy && npm start`, `NODE_ENV=test`, Node 24.22.1. Тестові `DATABASE_URL` і `DIRECT_URL` указують тільки на staging Neon; нові JWT, cookie та internal API секрети знаходяться у server env. Логи підтвердили застосування всіх 17 міграцій.
2. Браузер отримав `200` і `{"status":"ready"}` від `/health/ready`. Render service має порожній `healthCheckPath` у властивостях: інструмент створення не дозволив його задати. Це відкрита настройка перед production.
3. Через HTTPS `/shop` відкрив порожній каталог, а same-origin `/api/v1/products` повернув `200` та `{"data":[],"page":{"number":1,"size":20,"total":0}}`. Це підтверджує Browser → Next BFF → Render API → Neon staging для читання.
4. У браузері створено синтетичного Customer, виконано вхід і перевірено збереження сесії після reload `/dashboard`. Production Neon повторно перевірено read-only: 8 міграцій, 0 користувачів, 0 товарів, 0 замовлень. Нові CI в цьому інфраструктурному кроці не запускалися; CI вище належать точним комітам коду.
5. Окремого синтетичного Admin створено штатним `ADMIN_BOOTSTRAP_EMAIL`/`ADMIN_BOOTSTRAP_PASSWORD` під час запуску API. Через admin UI → BFF → API створено товар `STAGING-COFFEE-001`, 149,00 UAH, початковий запас 4. Після тесту обидві bootstrap-змінні встановлено в порожнє значення; повторний Render deploy `dep-dce1cl56e07s73amks00` завершився `live`. Обліковий запис Admin залишається тільки в staging БД; його пароль не записано в документ і Git.
6. Під Customer через HTTPS товар додано до кошика, quote повернув 149,00 UAH, синтетичний COD checkout створив одне замовлення. Історія показала його після reload. Read-only перевірка staging PostgreSQL: 2 користувачі, 1 товар, 1 замовлення, 1 позиція замовлення, 1 checkout request, 2 stock movements; запас товару зменшився 4 → 3. Повторна read-only перевірка production: 0 користувачів, 0 товарів, 0 замовлень, 8 міграцій.

## Обмеження та відкриті пункти

- Перший HTTPS smoke знайшов відсутній перехід з модального кошика до `/checkout` і загальний текст замість збереженого опису товару. У `codex/staging` підготовлено CTA лише за серверним прапорцем тестового checkout та показ опису з DTO; браузерний тест додано до pair workflow. Потрібні успішні CI й повторний HTTPS smoke. Production checkout лишається вимкненим до живої перевірки Нової пошти.
- Для цієї правки локально пройшли ESLint, format gate, tooling, 21 контрактний тест, contract checksum і TypeScript typecheck. Локальний `next build` не завершився: середовище не може завантажити Geist, Inter і Playfair із Google Fonts. Це не помилка компонентів; збірку має підтвердити GitHub CI. `npm audit` локально не запустився, бо команда `npm` відсутня в PATH; CI запускає повний audit.
- E2E перевірив один успішний checkout. Повтор з тим самим idempotency key, відновлення після втраченої відповіді, race та скасування резерву перевірені у CI, але не повторювалися в живому staging. Не зараховувати їх як live smoke.
- На dashboard Customer видно заголовок про керування товарами/клієнтами та вкладки `Customers`, `Analytics`, `Activity`, `Newsletter`, `Settings`; рольова поведінка цих вкладок не перевірена. Порожня сума показується як `$0.00` замість гривні.
- Render Free має спільний ліміт 750 годин роботи сервісів на workspace за місяць; наявні інші Free сервіси можуть його вичерпувати. Фактичний залишок не перевірений: dashboard billing вимагав вхід. Free service засинає, тому перший запит може бути повільним. Трафік і build pipeline minutes також мають включені місячні ліміти; за їх перевищення за наявності платіжного методу можуть нараховуватися додаткові платежі. Подальші deployment без потреби не запускати.
- Зовнішній staging URL доступний в інтернеті. `NODE_ENV=test` відкриває синтетичний checkout adapter; використовувати лише ізольовану БД, без реальних контактів/замовлень, а після перевірки вимкнути або видалити тестовий service. Реальна Нова пошта й production checkout залишаються окремими задачами.
- Потрібні: підтвердити виправлення CI та HTTPS smoke, підготувати release manifest і налаштувати Render health check. До цього production реліз не починати.

Джерела лімітів: [Render Free](https://render.com/docs/free), [Neon pricing](https://neon.com/pricing). Сумісність старого production web і нового API описана в [матриці](PRODUCTION_WEB_COMPAT_2026_12_11_UA.md).
