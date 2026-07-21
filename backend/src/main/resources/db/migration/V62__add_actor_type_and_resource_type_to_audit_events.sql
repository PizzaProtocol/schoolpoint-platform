-- Добавление actor_type и resource_type в таблицу аудита
-- ActorType определяет тип инициатора: USER, SYSTEM_ADMIN, ADMINISTRATOR, SYSTEM, SCHEDULER, SERVICE_ACCOUNT
-- ResourceType определяет тип ресурса: USER, ROLE, SUBJECT, TOPIC, LESSON и т.д.

ALTER TABLE audit_events
    ADD COLUMN actor_type VARCHAR(30);

ALTER TABLE audit_events
    ADD COLUMN resource_type VARCHAR(30);

CREATE INDEX idx_audit_events_actor_type ON audit_events(actor_type);
CREATE INDEX idx_audit_events_resource_type ON audit_events(resource_type);
CREATE INDEX idx_audit_events_actor_type_occurred ON audit_events(actor_type, occurred_at DESC);
CREATE INDEX idx_audit_events_resource_type_occurred ON audit_events(resource_type, occurred_at DESC);
