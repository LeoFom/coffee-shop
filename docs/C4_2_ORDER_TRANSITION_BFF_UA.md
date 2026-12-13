# C4.2 — BFF дії замовлення

Web-контракт синхронізовано з API `873893c10a446d5ec6e874e7a655e7a321eccbd4` (SHA-256 `7b1550b82f4225e9d8c3c12191641133c6ba7c5730b5f2a86853320cfd089bf0`). `POST /api/v1/admin/orders/:id/actions` приймає лише типізовані `accept`, `cancel`, `ship`, `deliver` з `operationId` і `expectedRevision`. BFF перевіряє Origin, шлях, тіло та відповідь; Fastify окремо перевіряє сесію, роль і переходи.

У синтетичному pair CI браузер викликає BFF для Customer і Admin; API повинен повернути 403 для Customer, 200 для Admin, повтор без нового stock movement. Старе `LegacyUntracked` замовлення не створює запас при cancel. Тестова PostgreSQL ізольована й не містить реальних покупців.

Відкрито: C4.3 менеджерський інтерфейс, C4.4 COD accounting, C4.5 сторінка історії для покупця, C5 live НП. Цей BFF-крок не змінює `dev`, Render або production БД.
