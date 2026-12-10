# C3.2 — quote через BFF

Гілка `codex/c3-2-quote-bff` спирається на web C3.1 і API `codex/c3-2-money-quote`. Next приймає `POST /api/v1/checkout/quotes` лише із same-origin браузера, суворо перевіряє `cartRevision` і типізовані delivery refs, пересилає запит через server-to-server API й перевіряє повний QuoteDTO у відповіді. Клієнтські суми, знижки та валюта відхиляються до виклику API. Приватний результат має `Cache-Control: no-store`.

Quote містить рядки, ціну в копійках, 0 знижки, 0 у складі замовлення за доставку, `recipient_pays_carrier` і `carrierEstimateMinor=null`: перевізнику оплачує отримувач окремо. Це правило потребує підтвердження власника перед релізом. Реальної перевірки Нової пошти ще немає; API дозволяє лише синтетичний test adapter в `NODE_ENV=test`, а у production відповідає 503. Checkout UI залишається вимкненим до C3.3–C3.5. Quote не резервує запас і не є замовленням.

Перевірки: unit BFF контракту, frontend gates і парний браузерний сценарій на disposable PostgreSQL із синтетичним користувачем/товаром. Він перевіряє browser → BFF → Fastify → PostgreSQL, відхилення підробленої суми та відсутність списання запасу. Міграція production і smoke на живих даних не виконуються в цьому квитку. Решта питань — [реєстр](OPEN_ITEMS_UA.md).
