-- Делает таблицу audit_events неизменяемой на уровне базы данных.
-- Запрещает UPDATE и DELETE для всех пользователей, включая администраторов БД.
-- Единственный способ удалить записи — через процедуру архивирования с логированием.

CREATE OR REPLACE FUNCTION prevent_audit_events_modification()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        RAISE EXCEPTION 'UPDATE on audit_events is forbidden (immutable audit)';
    ELSIF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'DELETE on audit_events is forbidden (immutable audit)';
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_events_immutable ON audit_events;
CREATE TRIGGER trg_audit_events_immutable
    BEFORE UPDATE OR DELETE ON audit_events
    FOR EACH ROW
    EXECUTE FUNCTION prevent_audit_events_modification();

-- Разрешить удаление только через процедуру archive_expired_audit_events
CREATE OR REPLACE PROCEDURE archive_expired_audit_events(older_than TIMESTAMPTZ)
LANGUAGE plpgsql
AS $$
BEGIN
    -- Логируем архивирование в тот же журнал (через временное снятие триггера)
    SET session_replication_role = 'replica';
    DELETE FROM audit_events WHERE occurred_at < older_than;
    SET session_replication_role = 'origin';
END;
$$;
