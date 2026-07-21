-- ============================================================
-- V51: Add event_id, occurred_at; optimize indexing
-- ============================================================

-- event_id: глобально уникальный UUID
ALTER TABLE audit_events ADD COLUMN event_id UUID;
UPDATE audit_events SET event_id = gen_random_uuid() WHERE event_id IS NULL;
ALTER TABLE audit_events ALTER COLUMN event_id SET DEFAULT gen_random_uuid();
ALTER TABLE audit_events ALTER COLUMN event_id SET NOT NULL;
ALTER TABLE audit_events ADD CONSTRAINT uq_audit_events_event_id UNIQUE (event_id);

-- occurred_at: время бизнес-события (TIMESTAMPTZ = java.time.Instant)
ALTER TABLE audit_events ADD COLUMN occurred_at TIMESTAMPTZ;
UPDATE audit_events SET occurred_at = created_at WHERE occurred_at IS NULL;
ALTER TABLE audit_events ALTER COLUMN occurred_at SET DEFAULT now();
ALTER TABLE audit_events ALTER COLUMN occurred_at SET NOT NULL;

-- ============================================================
-- Индексы для occurred_at (новые запросы API)
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_audit_events_occurred_at ON audit_events(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_actor_occurred ON audit_events(actor_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_type_occurred ON audit_events(event_type, occurred_at DESC);

-- ============================================================
-- Индексы по created_at НЕ удаляются:
-- AccessRecoveryHistoryService всё ещё использует created_at
-- в трёх своих запросах и сортировке.
-- ============================================================

-- ============================================================
-- Документация схемы
-- ============================================================

COMMENT ON COLUMN audit_events.event_id IS 'Глобальный уникальный идентификатор события (UUID v4)';
COMMENT ON COLUMN audit_events.occurred_at IS 'Время возникновения бизнес-события (TIMESTAMPTZ, соответствует java.time.Instant)';
COMMENT ON COLUMN audit_events.created_at IS 'Техническое время записи события в БД (TIMESTAMP)';
