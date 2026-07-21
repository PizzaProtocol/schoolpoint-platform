-- Hash Chain для целостности аудита (Audit Integrity)
-- Каждая запись хранит SHA-256 хэш своего содержимого + хэш предыдущей записи
-- Любое изменение записи разрывает цепочку

ALTER TABLE audit_events
    ADD COLUMN hash VARCHAR(64);

ALTER TABLE audit_events
    ADD COLUMN previous_hash VARCHAR(64);

CREATE INDEX idx_audit_events_hash ON audit_events(hash);
