package ru.ildar.schoolpoint.export;

/**
 * Исключение, возникающее при ошибке экспорта данных.
 *
 * @since 1.0
 */
public class ExportException extends RuntimeException {

    public ExportException(String message, Throwable cause) {
        super(message, cause);
    }

    public ExportException(String message) {
        super(message);
    }
}
