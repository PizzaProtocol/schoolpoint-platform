package ru.ildar.schoolpoint.export;

import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("ExcelExporter — экспорт в Excel с поддержкой многострочности")
class ExcelExporterTest {

    @Test
    @DisplayName("по умолчанию (multiline=false) текст не переносится — одна строка на ячейку")
    void defaultModeNoMultiline() throws IOException {
        ExcelExporter exporter = new ExcelExporter(new ExportSettings());
        List<String> columns = List.of("Текст");
        List<List<String>> rows = List.of(
                List.of("Короткий текст")
        );

        byte[] xlsx = exporter.export(columns, rows);

        try (XSSFWorkbook workbook = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            Sheet sheet = workbook.getSheetAt(0);
            Row dataRow = sheet.getRow(1);
            Cell cell = dataRow.getCell(0);
            assertThat(cell.getStringCellValue()).isEqualTo("Короткий текст");
        }
    }

    @Test
    @DisplayName("setMultiline(true) активирует перенос текста по ширине ячейки")
    void multilineEnabledActivatesWrapText() throws IOException {
        ExportSettings settings = new ExportSettings().setMultiline(true).setFieldWidth(10);
        ExcelExporter exporter = new ExcelExporter(settings);
        List<String> columns = List.of("Описание");
        List<List<String>> rows = List.of(
                List.of("Это довольно длинный текст для проверки переноса")
        );

        byte[] xlsx = exporter.export(columns, rows);

        try (XSSFWorkbook workbook = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            Sheet sheet = workbook.getSheetAt(0);
            Row dataRow = sheet.getRow(1);
            Cell cell = dataRow.getCell(0);
            assertThat(cell.getStringCellValue()).isEqualTo("Это довольно длинный текст для проверки переноса");
            // В многострочном режиме должен быть включён wrapText
            assertThat(cell.getCellStyle().getWrapText()).isTrue();
        }
    }

    @Test
    @DisplayName("короткий текст — одна строка, перенос не требуется")
    void shortTextSingleLine() throws IOException {
        ExportSettings settings = new ExportSettings().setMultiline(true).setFieldWidth(50);
        ExcelExporter exporter = new ExcelExporter(settings);
        List<String> columns = List.of("Текст");
        List<List<String>> rows = List.of(
                List.of("Короткий текст")
        );

        byte[] xlsx = exporter.export(columns, rows);

        try (XSSFWorkbook workbook = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            Sheet sheet = workbook.getSheetAt(0);
            Row dataRow = sheet.getRow(1);
            Cell cell = dataRow.getCell(0);
            assertThat(cell.getStringCellValue()).isEqualTo("Короткий текст");
            // Одна строка — высота не должна быть увеличена
            assertThat(dataRow.getHeight()).isEqualTo((short) -1); // авто-высота по умолчанию
        }
    }

    @Test
    @DisplayName("средний текст — переносится на 2–3 строки, данные не обрезаны")
    void mediumTextWrapsIntoMultipleLines() throws IOException {
        ExportSettings settings = new ExportSettings().setMultiline(true).setFieldWidth(15);
        ExcelExporter exporter = new ExcelExporter(settings);
        List<String> columns = List.of("Текст");
        List<List<String>> rows = List.of(
                List.of("Школьный экспорт данных в Excel и PDF")
        );

        byte[] xlsx = exporter.export(columns, rows);

        try (XSSFWorkbook workbook = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            Sheet sheet = workbook.getSheetAt(0);
            Row dataRow = sheet.getRow(1);
            Cell cell = dataRow.getCell(0);
            String value = cell.getStringCellValue();
            assertThat(value).isEqualTo("Школьный экспорт данных в Excel и PDF");
            // wrapText должен быть включён
            assertThat(cell.getCellStyle().getWrapText()).isTrue();
        }
    }

    @Test
    @DisplayName("длинный текст — переносится на много строк, без обрезания")
    void longTextWrapsWithoutTruncation() throws IOException {
        ExportSettings settings = new ExportSettings().setMultiline(true).setFieldWidth(20);
        ExcelExporter exporter = new ExcelExporter(settings);
        List<String> columns = List.of("Текст");
        StringBuilder longText = new StringBuilder();
        for (int i = 0; i < 15; i++) {
            longText.append("Слово").append(i).append(" ");
        }
        List<List<String>> rows = List.of(
                List.of(longText.toString().trim())
        );

        byte[] xlsx = exporter.export(columns, rows);

        try (XSSFWorkbook workbook = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            Sheet sheet = workbook.getSheetAt(0);
            Row dataRow = sheet.getRow(1);
            Cell cell = dataRow.getCell(0);
            String value = cell.getStringCellValue();
            // Полный текст должен быть сохранён в ячейке
            assertThat(value).isEqualTo(longText.toString().trim());
            assertThat(cell.getCellStyle().getWrapText()).isTrue();
            // Высота строки должна быть установлена (multiple lines)
            assertThat(dataRow.getHeight()).isGreaterThan((short) 0);
        }
    }

    @Test
    @DisplayName("при multiline=false поведение не меняется (регрессионный тест)")
    void multilineDisabledNoRegression() throws IOException {
        ExportSettings settings = new ExportSettings().setMultiline(false);
        ExcelExporter exporter = new ExcelExporter(settings);
        List<String> columns = List.of("Текст");
        List<List<String>> rows = List.of(
                List.of("Длинный текст который мог бы переноситься но не должен")
        );

        byte[] xlsx = exporter.export(columns, rows);

        try (XSSFWorkbook workbook = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            Sheet sheet = workbook.getSheetAt(0);
            Row dataRow = sheet.getRow(1);
            Cell cell = dataRow.getCell(0);
            assertThat(cell.getStringCellValue())
                    .isEqualTo("Длинный текст который мог бы переноситься но не должен");
            assertThat(cell.getCellStyle().getWrapText()).isFalse();
        }
    }

    @Test
    @DisplayName("экспорт из списка карт работает корректно")
    void exportFromMaps() throws IOException {
        ExportSettings settings = new ExportSettings().setMultiline(true).setFieldWidth(30);
        ExcelExporter exporter = new ExcelExporter(settings);
        List<String> columns = List.of("name", "value");
        List<Map<String, String>> rows = List.of(
                Map.of("name", "Первый", "value", "Значение первого"),
                Map.of("name", "Второй", "value", "Значение второго")
        );

        byte[] xlsx = exporter.exportMaps(columns, rows);

        try (XSSFWorkbook workbook = new XSSFWorkbook(new ByteArrayInputStream(xlsx))) {
            Sheet sheet = workbook.getSheetAt(0);
            Row header = sheet.getRow(0);
            assertThat(header.getCell(0).getStringCellValue()).isEqualTo("name");
            assertThat(header.getCell(1).getStringCellValue()).isEqualTo("value");

            Row row1 = sheet.getRow(1);
            assertThat(row1.getCell(0).getStringCellValue()).isEqualTo("Первый");
            assertThat(row1.getCell(1).getStringCellValue()).isEqualTo("Значение первого");

            Row row2 = sheet.getRow(2);
            assertThat(row2.getCell(0).getStringCellValue()).isEqualTo("Второй");
            assertThat(row2.getCell(1).getStringCellValue()).isEqualTo("Значение второго");
        }
    }

    @Test
    @DisplayName("null настройки используют значения по умолчанию")
    void nullSettingsUseDefaults() {
        ExcelExporter exporter = new ExcelExporter(null);
        assertThat(exporter).isNotNull();
    }
}
