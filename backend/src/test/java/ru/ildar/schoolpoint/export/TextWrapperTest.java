package ru.ildar.schoolpoint.export;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import java.util.List;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("TextWrapper — перенос текста по ширине поля (word-wrap)")
class TextWrapperTest {

    @Test
    @DisplayName("null текст возвращает пустой список")
    void nullTextReturnsEmptyList() {
        assertThat(TextWrapper.wrap(null, 40)).isEmpty();
    }

    @Test
    @DisplayName("пустой текст возвращает пустой список")
    void emptyTextReturnsEmptyList() {
        assertThat(TextWrapper.wrap("", 40)).isEmpty();
    }

    @Test
    @DisplayName("неположительная ширина поля выбрасывает исключение")
    void nonPositiveFieldWidthThrows() {
        assertThatThrownBy(() -> TextWrapper.wrap("text", 0))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> TextWrapper.wrap("text", -5))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Nested
    @DisplayName("Короткий текст — помещается в одну строку")
    class ShortText {

        @Test
        @DisplayName("текст короче ширины поля — одна строка без изменений")
        void shortTextSingleLine() {
            List<String> lines = TextWrapper.wrap("Привет, мир!", 40);
            assertThat(lines).containsExactly("Привет, мир!");
        }

        @Test
        @DisplayName("текст ровно шириной поля — одна строка")
        void textExactlyFieldWidth() {
            List<String> lines = TextWrapper.wrap("1234567890", 10);
            assertThat(lines).containsExactly("1234567890");
        }

        @Test
        @DisplayName("одно слово короче ширины поля — без переноса")
        void singleWordShorterThanWidth() {
            List<String> lines = TextWrapper.wrap("Разработка", 20);
            assertThat(lines).containsExactly("Разработка");
        }
    }

    @Nested
    @DisplayName("Средний текст — перенос на 2–3 строки по ширине поля")
    class MediumText {

        @Test
        @DisplayName("предложение из нескольких слов переносится по словам")
        void multiWordWrapByWords() {
            String text = "Это пример среднего текста для проверки переноса строк";
            List<String> lines = TextWrapper.wrap(text, 12);

            assertThat(lines).isNotEmpty();
            java.util.OptionalInt maxLen = lines.stream().mapToInt(String::length).max();
            assertThat(maxLen.isPresent()).as("должна быть хотя бы одна строка").isTrue();
            if (maxLen.isPresent()) {
                assertThat(maxLen.getAsInt())
                        .as("никакая строка не должна превышать поле, если есть пробелы")
                        .isLessThanOrEqualTo(12);
            }
            // Текст не должен быть обрезан — все слова присутствуют
            String joined = String.join(" ", lines);
            assertThat(joined.contains("Это")).isTrue();
            assertThat(joined.contains("пример")).isTrue();
            assertThat(joined.contains("среднего")).isTrue();
            assertThat(joined.contains("текста")).isTrue();
            assertThat(joined.contains("для")).isTrue();
            assertThat(joined.contains("проверки")).isTrue();
            assertThat(joined.contains("переноса")).isTrue();
            assertThat(joined.contains("строк")).isTrue();
        }

        @Test
        @DisplayName("переносится на 2–3 строки при width=15")
        void wrapsIntoTwoToThreeLines() {
            String text = "Школьный экспорт данных в Excel и PDF";
            List<String> lines = TextWrapper.wrap(text, 15);

            assertThat(lines.size()).isGreaterThanOrEqualTo(2);
            assertThat(lines.size()).isLessThanOrEqualTo(4);
            // Порядок слов сохранён
            String flat = String.join("", lines);
            assertThat(flat).contains("ШкольныйэкспортданныхвExcelиPDF");
        }
    }

    @Nested
    @DisplayName("Длинный текст — перенос на много строк с проверкой высоты")
    class LongText {

        @Test
        @DisplayName("длинный текст разбивается на много строк без обрезания")
        void longTextWrapsIntoManyLines() {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 20; i++) {
                sb.append("Слово").append(i).append(" ");
            }
            String text = sb.toString().trim();

            List<String> lines = TextWrapper.wrap(text, 20);

            assertThat(lines.size()).isGreaterThan(3);
            // Нет обрезания: склеивание всех строк должно дать все исходные слова
            String joined = String.join(" ", lines);
            assertThat(joined).contains("Слово0");
            assertThat(joined).contains("Слово10");
            assertThat(joined).contains("Слово19");
        }

        @Test
        @DisplayName("слово длиннее поля разрывается по символам")
        void longWordForcedBreak() {
            String longWord = "Абвгдежзийклмнопрстуфхцчшщъыьэюя"; // 33 символа
            List<String> lines = TextWrapper.wrap(longWord, 10);

            assertThat(lines.size()).isGreaterThan(1);
            // Все фрагменты вместе должны восстановить исходное слово
            String reconstructed = String.join("", lines);
            assertThat(reconstructed).isEqualTo(longWord);
            // Каждая строка не длиннее fieldWidth (кроме возможного последнего фрагмента)
            java.util.OptionalInt maxLen2 = lines.stream().mapToInt(String::length).max();
            assertThat(maxLen2.isPresent()).as("должна быть хотя бы одна строка").isTrue();
            if (maxLen2.isPresent()) {
                assertThat(maxLen2.getAsInt())
                        .as("никакой фрагмент не должен превышать ширину поля")
                        .isLessThanOrEqualTo(10);
            }
        }

        @Test
        @DisplayName("явные переносы строк (\n) сохраняются как отдельные строки")
        void explicitLineBreaksPreserved() {
            String text = "Первая строка\nВторая строка\nТретья строка";
            List<String> lines = TextWrapper.wrap(text, 100);

            assertThat(lines).containsExactly("Первая строка", "Вторая строка", "Третья строка");
        }

        @Test
        @DisplayName("смешанный текст с явными переносами и длинными словами")
        void mixedTextWithHardBreaksAndLongWords() {
            String text = "Коротко\nЭтооченьдлинноесловобезпробеловкотороенепомещается\nИ снова кратко";
            List<String> lines = TextWrapper.wrap(text, 12);

            assertThat(lines.get(0)).isEqualTo("Коротко");
            // Длинное слово разорвано по символам
            assertThat(lines.stream().anyMatch(l -> l.startsWith("Этооченьдлин"))).isTrue();
            assertThat(lines.get(lines.size() - 1)).isEqualTo("И снова кратко");
        }
    }

    @Test
    @DisplayName("все символы текста сохраняются (нет потери данных)")
    void noDataLoss() {
        String original = "Это полное предложение с разными словами для проверки что ничего не потеряется при переносе";
        List<String> lines = TextWrapper.wrap(original, 25);

        // Собираем все символы, исключая пробелы между строками
        StringBuilder allChars = new StringBuilder();
        for (String line : lines) {
            allChars.append(line);
        }
        // Проверяем, что все не-пробельные символы исходного текста присутствуют
        for (int i = 0; i < original.length(); i++) {
            char ch = original.charAt(i);
            if (!Character.isWhitespace(ch)) {
                assertThat(allChars.indexOf(String.valueOf(ch)) >= 0)
                        .as("символ '%c' не должен теряться при переносе", ch)
                        .isTrue();
            }
        }
    }
}
