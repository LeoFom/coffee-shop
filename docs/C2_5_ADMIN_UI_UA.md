# C2.5 — адмінська форма каталогу

## Межа реалізації

Адмінський список отримує повний ProductDTO з v1 API, а не старий тип товару без `revision`. Форма створює товар через `POST /api/v1/admin/products`, редагує через `PATCH /api/v1/admin/products/:id` з `expectedRevision`, а архівує через той самий PATCH після підтвердження. Відновлення архівного товару можливе в edit через `isActive`. Фільтри, URL, кількість результатів і дата створення залишаються серверними. Роль перевіряє Fastify за БД; показ кнопки в UI не дає прав.

Форма передає цілу UAH суму в копійках, SKU, категорію, статус, опис, HTTPS фото й підтримані CoffeeDetails (тип, roast, походження, спосіб обробки, вагу, висоту, SCA, частки арабіки/робусти, дату, смакові ноти, способи заварювання). Неіснуючі у write DTO числові сенсорні рейтинги та member discount не редагуються. Порожні nullable поля стають `null`; усі значення проходять ту саму strict Zod-схему, що й API. В історичного товару з USD ціною порожнє поле зберігає стару ціну; введена нова сума явно переводить його на UAH без автоматичного курсу. Зміна Coffee на іншу категорію потребує підтвердження перед надсиланням `coffeeDetails: null`.

Початковий запас задається лише при створенні й отримує baseline ledger у C2.4. Після створення модальне вікно «Adjust stock» надсилає `delta`, `reason` і UUID `operationId` через Next BFF до Fastify. Поки значення не змінені, повтор після мережевої помилки використовує той самий ID; зміна значень створює новий. API контролює невід'ємність і ідемпотентність. Архівація не видаляє товар або його рухи.

Для зображень працює лише контрольований API allowlist `PRODUCT_IMAGE_HOSTS`: URL має бути HTTPS і точний host зі списку. Порожній URL або помилка завантаження показує placeholder. Публічні картка/деталі й кошик використовують пряме зображення без Vercel Image Optimization; сховище або завантаження файлів не налаштоване. Не використовувати фото стороннього каталогу без права. Реальний host і матеріали має надати власник; історичний `next.config.ts` не встановлює право на фото.

## Перевірки і відкриті питання

Unit/contract тести перевіряють гроші, null/omitted, CoffeeDetails, відсутність stock у PATCH та BFF маршрут коригування. [Frontend CI для commit `62c9bc2`](https://github.com/LeoFom/coffee-shop/actions/runs/48553146095) пройшов: install, audit high, lint, format, contract lock, tooling, contract тести, typecheck і build. [Парний CI для того самого commit](https://github.com/LeoFom/coffee-shop/actions/runs/48553146101) пройшов: Next + API commit `f93ed19` + тимчасова PostgreSQL, міграції, HTTP create → admin read → stock adjustment/replay → edit → shop → archive. На production записів не створювали.

Локальний `next build` у поточній Windows сесії не може завантажити Google Fonts; GitHub CI build пройшов. У тому самому парному CI браузерний Chrome smoke пройшов create → reload → edit → stock → archive через кнопки форми. Це не замінює production smoke. Решта відкритих пунктів — [реєстр](OPEN_ITEMS_UA.md): реальні товари/фото, production міграція, старий checkout і відновлення пароля. У `dev` та production цей квиток нічого не змінює.

Перший frontend CI зупинився на [новому high advisory cross-spawn](https://github.com/advisories/GHSA-w3gc-668g-rf8f); додатково виявлено [low advisory minimatch](https://github.com/advisories/GHSA-3924-r96c-gp9w). Web і API отримали точкові overrides 7.1.1/11.0.10. В API локальний `ts-node-dev` замінено вже наявним `tsx watch`, що прибрало транзитивний moderate glob без виправлення. Локальний повторний audit обох repo показав 0; [API CI](https://github.com/LeoFom/fastify-prisma-app/actions/runs/48550612309) та frontend CI пройшли. Парний workflow закріплює точний API commit після цього виправлення.
