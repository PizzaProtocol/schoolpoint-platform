package ru.ildar.schoolpoint.audit.model;

/**
 * Тип нарушения целостности цепочки хэшей аудита.
 */
public enum IntegrityViolationType {
    /**
     * Хэш записи не соответствует ожидаемому.
     * Вычисляется как SHA-256(previousHash + canonicalJSON(entity)).
     * Причина: данные записи были изменены после сохранения.
     */
    HASH_MISMATCH,

    /**
     * previousHash текущей записи не совпадает с hash предыдущей записи.
     * Причина: запись была удалена или вставлена посторонняя запись.
     */
    CHAIN_BROKEN
}
