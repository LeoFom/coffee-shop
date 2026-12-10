# C3.3 — checkout BFF і наскрізний тест

Гілка `codex/c3-3-checkout-bff` спирається на C3.2 і фіксує API commit у `contract-lock.json`. Same-origin `POST /api/v1/orders` приймає тільки строгий checkout DTO і UUID `Idempotency-Key`, передає ключ серверним fetch та перевіряє структуру чека. `GET /api/v1/checkout/requests/:key` дає відновити завершений чек; власника перевіряє API. Відповідь `Idempotency-Replayed` передається браузеру. Клієнт не може передати суму або валюту замовлення.

Ізольований browser тест виконує запити з контексту сторінки через Next.js BFF до Fastify/PostgreSQL: кошик → quote → checkout → повтор ключа → пошук чека. Це перевіряє контракт і передачу ключа; **кнопка checkout, збереження payload/key між перезавантаженнями та UX для невідомого результату належать C3.4**. Покупець поки не може оформити реальне замовлення через UI.

API створює замовлення лише в `NODE_ENV=test` із синтетичною адресою. У production quote та checkout залишаються 503 до live перевірки Нової пошти (C5.2). Потрібні підтвердження політики доставки, release rehearsal на копії БД, backup/rollback і окреме рішення про перемикання `dev`/production. Цей квиток не є релізом.
