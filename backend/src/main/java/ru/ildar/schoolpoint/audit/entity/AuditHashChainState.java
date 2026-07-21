package ru.ildar.schoolpoint.audit.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/**
 * Состояние цепочки хэшей аудита.
 *
 * <p>Содержит последний вычисленный хэш. Используется для обеспечения
 * линейности Hash Chain при конкурентной записи через PESSIMISTIC_WRITE lock.
 *
 * <p>Таблица всегда содержит ровно одну запись с id = 1.
 */
@Entity
@Table(name = "audit_hash_chain_state")
@Getter
@Setter
public class AuditHashChainState {

    @Id
    private Long id;

    @Column(name = "last_hash", nullable = false, length = 64)
    private String lastHash;

    @Column(name = "last_event_id", length = 36)
    private String lastEventId;
}
