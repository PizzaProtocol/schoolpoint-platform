package ru.ildar.schoolpoint.export;

/**
 * Настройки экспорта данных.
 * <p>
 * Предоставляет общие флаги управления форматом вывода, которые могут
 * использоваться различными экспортёрами (Excel, CSV, PDF и др.).
 *
 * <p>По умолчанию все опции выключены, что гарантирует обратную
 * совместимость с существующим поведением экспорта.
 *
 * @since 1.0
 */
public class ExportSettings {

    /** Многострочный режим: текст переносится по ширине поля/ячейки. */
    private boolean multiline;

    /** Ширина поля/ячейки в символах, по которой выполняется перенос.
     * Используется только когда {@code multiline == true}. */
    private int fieldWidth = 40;

    /**
     * Возвращает текущее значение флага многострочного режима.
     *
     * @return {@code true}, если включён многострочный режим переноса строк
     */
    public boolean isMultiline() {
        return multiline;
    }

    /**
     * Включает или выключает многострочный режим экспорта.
     * <p>
     * При {@code enabled = true} экспортёр активирует режим переноса текста
     * по ширине поля (word-wrap). При {@code enabled = false} — поведение
     * остаётся неизменным (одна строка на ячейку, без переносов).
     *
     * @param enabled {@code true} для включения многострочного режима,
     *                {@code false} для выключения (по умолчанию)
     * @return этот объект для цепочечного вызова (builder-стиль)
     */
    public ExportSettings setMultiline(boolean enabled) {
        this.multiline = enabled;
        return this;
    }

    /**
     * Возвращает ширину поля/ячейки в символах для переноса текста.
     *
     * @return ширина в символах (по умолчанию 40)
     */
    public int getFieldWidth() {
        return fieldWidth;
    }

    /**
     * Устанавливает ширину поля/ячейки в символах.
     *
     * @param fieldWidth ширина в символах, должна быть положительной
     * @return этот объект для цепочечного вызова
     * @throws IllegalArgumentException если ширина &le; 0
     */
    public ExportSettings setFieldWidth(int fieldWidth) {
        if (fieldWidth <= 0) {
            throw new IllegalArgumentException("fieldWidth must be positive, got: " + fieldWidth);
        }
        this.fieldWidth = fieldWidth;
        return this;
    }
}
