package ru.ildar.schoolpoint.audit.config;

/**
 * Константы для подсистемы Hash Chain аудита.
 *
 * <p>Единственный источник {@link #ZERO_HASH} для всех компонентов,
 * участвующих в обеспечении целостности журнала аудита.
 */
public final class AuditHashConstants {

    /**
     * Начальное значение хэша для первой записи цепочки.
     * 64 нулевых hex-символа (SHA-256 без предыдущего хэша).
     */
    public static final String ZERO_HASH = "0000000000000000000000000000000000000000000000000000000000000000";

    private AuditHashConstants() {
    }
}
