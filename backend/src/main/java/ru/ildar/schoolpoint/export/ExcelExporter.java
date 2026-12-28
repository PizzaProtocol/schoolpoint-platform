package ru.ildar.schoolpoint.export;

import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;
import java.util.Map;

/**
 * Экспорт табличных данных в Excel (.xlsx) с поддержкой многострочного режима.
 * <p>
 * Использует Apache POI. Когда {@link ExportSettings#isMultiline()} включён,
 * текст ячеек переносится по ширине колонки (word-wrap), а высота строки
 * увеличивается под количество перенесённых строк.
 *
 * <pre>
 *   ExportSettings settings = new ExportSettings()
 *       .setMultiline(true)
 *       .setFieldWidth(30);
 *   byte[] xlsx = new ExcelExporter(settings).export(columns, rows);
 * </pre>
 *
 * @since 1.0
 */
public class ExcelExporter {

    private final ExportSettings settings;

    /**
     * Создаёт экспортёр с заданными настройками.
     *
     * @param settings настройки экспорта (не {@code null})
     */
    public ExcelExporter(ExportSettings settings) {
        this.settings = settings != null ? settings : new ExportSettings();
    }

    /**
     * Экспортирует данные в Excel-файл (байты .xlsx).
     *
     * @param columns заголовки колонок
     * @param rows    строки данных, каждая строка — список значений по колонкам
     * @return содержимое .xlsx файла в виде массива байт
     */
    public byte[] export(List<String> columns, List<List<String>> rows) {
        return writeWorkbook(columns, normalizeRows(rows));
    }

    /**
     * Экспортирует данные из карт (ключ — имя колонки).
     *
     * @param columns порядок колонок
     * @param rows    строки, где каждая строка — Map{имя колонки -> значение}
     * @return содержимое .xlsx файла
     */
    public byte[] exportMaps(List<String> columns, List<Map<String, String>> rows) {
        List<List<String>> normalized = new java.util.ArrayList<>(rows.size());
        for (Map<String, String> row : rows) {
            List<String> values = new java.util.ArrayList<>(columns.size());
            for (String col : columns) {
                values.add(row.getOrDefault(col, ""));
            }
            normalized.add(values);
        }
        return writeWorkbook(columns, normalized);
    }

    private byte[] writeWorkbook(List<String> columns, List<List<String>> rows) {
        try (Workbook workbook = new XSSFWorkbook()) {
            Sheet sheet = workbook.createSheet("Export");

            // Заголовок
            Row headerRow = sheet.createRow(0);
            CellStyle headerStyle = createHeaderStyle(workbook);
            for (int i = 0; i < columns.size(); i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(columns.get(i));
                cell.setCellStyle(headerStyle);
            }

            // Данные
            boolean multiline = settings.isMultiline();
            int fieldWidth = settings.getFieldWidth();

            for (int r = 0; r < rows.size(); r++) {
                List<String> rowValues = rows.get(r);
                Row row = sheet.createRow(r + 1);

                int maxLines = 1;
                for (int c = 0; c < rowValues.size(); c++) {
                    Cell cell = row.createCell(c);
                    String value = rowValues.get(c);
                    cell.setCellValue(value);

                    CellStyle style = workbook.createCellStyle();
                    style.cloneStyleFrom(getDefaultStyle(workbook));

                    if (multiline) {
                        // Word-wrap: текст переносится по ширине ячейки
                        style.setWrapText(true);
                        List<String> wrapped = TextWrapper.wrap(value, fieldWidth);
                        maxLines = Math.max(maxLines, wrapped.size());
                    }

                    cell.setCellStyle(style);
                }

                if (multiline && maxLines > 1) {
                    // Высота строки пропорциональна количеству перенесённых строк
                    // Приблизительно 15 pt на строку (стандартная высота строки Excel ~15 pt)
                    row.setHeight((short) (maxLines * 15 * 20)); // в двухсотых пункта
                }
            }

            // Автоширина колонок
            for (int i = 0; i < columns.size(); i++) {
                sheet.autoSizeColumn(i);
            }

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            workbook.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new ExportException("Failed to export data to Excel", e);
        }
    }

    private List<List<String>> normalizeRows(List<List<String>> rows) {
        return rows;
    }

    private CellStyle createHeaderStyle(Workbook workbook) {
        CellStyle style = workbook.createCellStyle();
        Font font = workbook.createFont();
        font.setBold(true);
        style.setFont(font);
        return style;
    }

    private CellStyle getDefaultStyle(Workbook workbook) {
        CellStyle style = workbook.createCellStyle();
        style.setWrapText(false);
        return style;
    }
}
