-- Таблица состояния цепочки хэшей аудита.
-- Содержит ровно одну запись (id=1) с последним вычисленным хэшем.
-- PESSIMISTIC_WRITE lock на эту таблицу обеспечивает потокобезопасность
-- при конкурентной записи в audit_events.

CREATE TABLE audit_hash_chain_state (
    id BIGINT PRIMARY KEY,
    last_hash VARCHAR(64) NOT NULL DEFAULT '0000000000000000000000000000000000000000000000000000000000000000',
    last_event_id VARCHAR(36)
);

INSERT INTO audit_hash_chain_state (id, last_hash, last_event_id)
VALUES (1, '0000000000000000000000000000000000000000000000000000000000000000', NULL);
