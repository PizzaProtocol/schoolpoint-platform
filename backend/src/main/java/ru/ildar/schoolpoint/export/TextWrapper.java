package ru.ildar.schoolpoint.export;

import java.util.ArrayList;
import java.util.List;

/**
 * Утилита переноса текста по ширине поля (word-wrap).
 * <p>
 * Реализует два режима разбиения:
 * <ul>
 *   <li><b>перенос по словам</b> — слово не разрывается, если оно помещается
 *       в остаток текущей строки;</li>
 *   <li><b>принудительный разрыв по символам</b> — если слово длиннее ширины
 *       поля, оно разбивается на фрагменты по {@code fieldWidth} символов.</li>
 * </ul>
 *
 * <p>Все символы переноса строки в исходном тексте ({@code \n}, {@code \r})
 * обрабатываются как явные разрывы строк.
 *
 * @since 1.0
 */
public final class TextWrapper {

    private TextWrapper() {
    }

    /**
     * Разбивает текст на строки по заданной ширине поля.
     *
     * @param text     исходный текст (может быть {@code null} — вернётся пустой список)
     * @param fieldWidth ширина поля в символах, должна быть положительной
     * @return список строк, каждая не длиннее {@code fieldWidth} символов
     *         (кроме случаев, когда одно слово шире поля — тогда оно разрывается)
     * @throws IllegalArgumentException если {@code fieldWidth <= 0}
     */
    public static List<String> wrap(String text, int fieldWidth) {
        if (fieldWidth <= 0) {
            throw new IllegalArgumentException("fieldWidth must be positive, got: " + fieldWidth);
        }
        if (text == null || text.isEmpty()) {
            return List.of();
        }

        List<String> lines = new ArrayList<>();
        // Разбиваем на строки по явным символам переноса
        String[] hardLines = text.split("\r\n|\r|\n", -1);
        for (String hardLine : hardLines) {
            if (hardLine.isEmpty()) {
                lines.add("");
                continue;
            }
            lines.addAll(wrapLine(hardLine, fieldWidth));
        }
        return lines;
    }

    /**
     * Переносит одну строку без учёта явных символов перевода строки.
     */
    private static List<String> wrapLine(String line, int fieldWidth) {
        List<String> lines = new ArrayList<>();
        int pos = 0;
        int len = line.length();

        while (pos < len) {
            // Пропускаем ведущие пробелы в начале новой строки
            while (pos < len && Character.isWhitespace(line.charAt(pos))) {
                pos++;
            }
            if (pos >= len) {
                break;
            }

            int end = Math.min(pos + fieldWidth, len);

            if (end >= len) {
                // Остаток помещается в одну строку
                lines.add(line.substring(pos));
                break;
            }

            // Ищем последний пробел в пределах fieldWidth, чтобы разорвать по слову
            int spaceIdx = line.lastIndexOf(' ', end);
            if (spaceIdx > pos) {
                // Есть пробел, на котором можно разорвать — переносим по словам
                lines.add(line.substring(pos, spaceIdx));
                pos = spaceIdx + 1;
            } else {
                // Пробела нет в диапазоне — слово длиннее поля или нет пробелов вообще
                // Проверяем, есть ли пробел сразу после end
                if (end < len && line.charAt(end) == ' ') {
                    // Текущий фрагмент заканчивается ровно на границе поля, следующая — пробел
                    lines.add(line.substring(pos, end));
                    pos = end + 1;
                } else {
                    // Принудительный разрыв по символам (слово длиннее поля)
                    lines.add(line.substring(pos, end));
                    pos = end;
                }
            }
        }

        if (lines.isEmpty()) {
            lines.add("");
        }
        return lines;
    }
}
