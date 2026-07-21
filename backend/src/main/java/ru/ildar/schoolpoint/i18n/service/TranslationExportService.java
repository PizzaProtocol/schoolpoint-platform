package ru.ildar.schoolpoint.i18n.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.i18n.dto.TranslationExportRow;
import ru.ildar.schoolpoint.i18n.entity.I18nTranslationEntity;
import ru.ildar.schoolpoint.i18n.repository.I18nTranslationRepository;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.List;

@Service
public class TranslationExportService {

    private final I18nTranslationRepository repository;
    private final ObjectMapper objectMapper;

    public TranslationExportService(I18nTranslationRepository repository) {
        this.repository = repository;
        this.objectMapper = new ObjectMapper();
        this.objectMapper.registerModule(new JavaTimeModule());
        this.objectMapper.disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
    }

    public byte[] exportJson(String language) {
        try {
            List<TranslationExportRow> rows = loadRows(language);
            return objectMapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(rows);
        } catch (IOException e) {
            throw new RuntimeException("Failed to export translations as JSON", e);
        }
    }

    public byte[] exportCsv(String language) {
        List<TranslationExportRow> rows = loadRows(language);
        StringBuilder sb = new StringBuilder();
        sb.append("translation_key,language,value\n");
        for (TranslationExportRow row : rows) {
            sb.append(escapeCsv(row.translationKey())).append(',');
            sb.append(escapeCsv(row.language())).append(',');
            sb.append(escapeCsv(row.value())).append('\n');
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    public byte[] exportXlsx(String language) {
        List<TranslationExportRow> rows = loadRows(language);

        try (Workbook workbook = new XSSFWorkbook()) {
            Sheet sheet = workbook.createSheet("Translations");

            Row header = sheet.createRow(0);
            header.createCell(0).setCellValue("translation_key");
            header.createCell(1).setCellValue("language");
            header.createCell(2).setCellValue("value");

            int rowNum = 1;
            for (TranslationExportRow row : rows) {
                Row r = sheet.createRow(rowNum++);
                r.createCell(0).setCellValue(row.translationKey());
                r.createCell(1).setCellValue(row.language());
                r.createCell(2).setCellValue(row.value());
            }

            for (int i = 0; i < 3; i++) {
                sheet.autoSizeColumn(i);
            }

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            workbook.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new RuntimeException("Failed to export translations as XLSX", e);
        }
    }

    public byte[] exportAllLanguagesJson() {
        try {
            List<I18nTranslationEntity> all = repository.findAll();
            List<TranslationExportRow> rows = all.stream()
                .map(e -> new TranslationExportRow(e.getTranslationKey(), e.getLanguage(), e.getValue()))
                .toList();
            return objectMapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(rows);
        } catch (IOException e) {
            throw new RuntimeException("Failed to export all translations as JSON", e);
        }
    }

    public byte[] exportAllLanguagesCsv() {
        List<I18nTranslationEntity> all = repository.findAll();
        StringBuilder sb = new StringBuilder();
        sb.append("translation_key,language,value\n");
        for (I18nTranslationEntity e : all) {
            sb.append(escapeCsv(e.getTranslationKey())).append(',');
            sb.append(escapeCsv(e.getLanguage())).append(',');
            sb.append(escapeCsv(e.getValue())).append('\n');
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    public byte[] exportAllLanguagesXlsx() {
        List<I18nTranslationEntity> all = repository.findAll();

        try (Workbook workbook = new XSSFWorkbook()) {
            Sheet sheet = workbook.createSheet("Translations");

            Row header = sheet.createRow(0);
            header.createCell(0).setCellValue("translation_key");
            header.createCell(1).setCellValue("language");
            header.createCell(2).setCellValue("value");

            int rowNum = 1;
            for (I18nTranslationEntity e : all) {
                Row r = sheet.createRow(rowNum++);
                r.createCell(0).setCellValue(e.getTranslationKey());
                r.createCell(1).setCellValue(e.getLanguage());
                r.createCell(2).setCellValue(e.getValue());
            }

            for (int i = 0; i < 3; i++) {
                sheet.autoSizeColumn(i);
            }

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            workbook.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new RuntimeException("Failed to export all translations as XLSX", e);
        }
    }

    private List<TranslationExportRow> loadRows(String language) {
        if (language == null || language.isBlank()) {
            return repository.findAll().stream()
                .map(e -> new TranslationExportRow(e.getTranslationKey(), e.getLanguage(), e.getValue()))
                .toList();
        }
        return repository.findByLanguage(language.toUpperCase()).stream()
            .map(e -> new TranslationExportRow(e.getTranslationKey(), e.getLanguage(), e.getValue()))
            .toList();
    }

    private static String escapeCsv(String value) {
        if (value == null) return "";
        if (value.contains(",") || value.contains("\"") || value.contains("\n")) {
            return "\"" + value.replace("\"", "\"\"") + "\"";
        }
        return value;
    }
}
