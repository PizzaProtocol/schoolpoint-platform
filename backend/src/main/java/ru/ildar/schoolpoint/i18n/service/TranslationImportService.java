package ru.ildar.schoolpoint.i18n.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.i18n.dto.ImportReportResponse;
import ru.ildar.schoolpoint.i18n.dto.TranslationImportRow;
import ru.ildar.schoolpoint.i18n.entity.I18nTranslationEntity;
import ru.ildar.schoolpoint.i18n.repository.I18nTranslationRepository;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.*;

@Service
public class TranslationImportService {

    private static final Logger log = LoggerFactory.getLogger(TranslationImportService.class);

    private final I18nTranslationRepository repository;
    private final TranslationService translationService;
    private final Audit audit;
    private final ObjectMapper objectMapper;

    public TranslationImportService(I18nTranslationRepository repository,
                                    TranslationService translationService,
                                    Audit audit) {
        this.repository = repository;
        this.translationService = translationService;
        this.audit = audit;
        this.objectMapper = new ObjectMapper();
        this.objectMapper.registerModule(new JavaTimeModule());
    }

    @Transactional
    public ImportReportResponse importJson(byte[] content, boolean dryRun, boolean overwrite) {
        try {
            List<TranslationImportRow> rows = objectMapper.readValue(content, new TypeReference<>() {});
            ImportReportResponse result = processImport(rows, dryRun, overwrite);
            audit.record()
                .custom(AuditEventType.IMPORT_COMPLETED, "TRANSLATION_IMPORT", "json", "Translation Import",
                        ContentDetails.of("TRANSLATION_IMPORT", "json", "Translation Import", "IMPORT_JSON"))
                .commit();
            return result;
        } catch (Exception e) {
            throw new RuntimeException("Failed to parse JSON import file", e);
        }
    }

    @Transactional
    public ImportReportResponse importCsv(byte[] content, boolean dryRun, boolean overwrite) {
        try {
            List<TranslationImportRow> rows = new ArrayList<>();
            BufferedReader reader = new BufferedReader(
                new InputStreamReader(new ByteArrayInputStream(content), StandardCharsets.UTF_8));

            String header = reader.readLine();
            if (header == null) {
                throw new IllegalArgumentException("CSV file is empty");
            }

            String line;
            int lineNum = 1;
            while ((line = reader.readLine()) != null) {
                lineNum++;
                if (line.isBlank()) continue;
                String[] parts = parseCsvLine(line);
                if (parts.length < 3) {
                    log.warn("Skipping malformed CSV line {}: {}", lineNum, line);
                    continue;
                }
                rows.add(new TranslationImportRow(parts[0].trim(), parts[1].trim(), parts[2].trim()));
            }

            ImportReportResponse result = processImport(rows, dryRun, overwrite);
            audit.record()
                .custom(AuditEventType.IMPORT_COMPLETED, "TRANSLATION_IMPORT", "csv", "Translation Import",
                        ContentDetails.of("TRANSLATION_IMPORT", "csv", "Translation Import", "IMPORT_CSV"))
                .commit();
            return result;
        } catch (Exception e) {
            throw new RuntimeException("Failed to parse CSV import file", e);
        }
    }

    @Transactional
    public ImportReportResponse importXlsx(byte[] content, boolean dryRun, boolean overwrite) {
        try (Workbook workbook = new XSSFWorkbook(new ByteArrayInputStream(content))) {
            Sheet sheet = workbook.getSheetAt(0);
            List<TranslationImportRow> rows = new ArrayList<>();

            DataFormatter formatter = new DataFormatter();
            for (int i = 1; i <= sheet.getLastRowNum(); i++) {
                Row row = sheet.getRow(i);
                if (row == null) continue;

                String key = formatter.formatCellValue(row.getCell(0));
                String lang = formatter.formatCellValue(row.getCell(1));
                String value = formatter.formatCellValue(row.getCell(2));

                if (key == null || key.isBlank()) continue;

                rows.add(new TranslationImportRow(key.trim(), lang.trim(), value.trim()));
            }

            ImportReportResponse result = processImport(rows, dryRun, overwrite);
            audit.record()
                .custom(AuditEventType.IMPORT_COMPLETED, "TRANSLATION_IMPORT", "xlsx", "Translation Import",
                        ContentDetails.of("TRANSLATION_IMPORT", "xlsx", "Translation Import", "IMPORT_XLSX"))
                .commit();
            return result;
        } catch (Exception e) {
            throw new RuntimeException("Failed to parse XLSX import file", e);
        }
    }

    private ImportReportResponse processImport(List<TranslationImportRow> rows, boolean dryRun, boolean overwrite) {
        List<ImportReportResponse.ImportRowResult> details = new ArrayList<>();
        int created = 0, updated = 0, skipped = 0, failed = 0;

        for (TranslationImportRow row : rows) {
            try {
                String lang = row.language().toUpperCase();
                boolean exists = repository.existsByTranslationKeyAndLanguage(row.translationKey(), lang);

                if (exists && !overwrite) {
                    skipped++;
                    details.add(new ImportReportResponse.ImportRowResult(
                        row.translationKey(), lang,
                        ImportReportResponse.ImportRowResult.Status.SKIPPED,
                        "Already exists, overwrite=false"));
                    continue;
                }

                if (dryRun) {
                    if (exists) {
                        updated++;
                        details.add(new ImportReportResponse.ImportRowResult(
                            row.translationKey(), lang,
                            ImportReportResponse.ImportRowResult.Status.UPDATED,
                            "Would update (dry-run)"));
                    } else {
                        created++;
                        details.add(new ImportReportResponse.ImportRowResult(
                            row.translationKey(), lang,
                            ImportReportResponse.ImportRowResult.Status.CREATED,
                            "Would create (dry-run)"));
                    }
                    continue;
                }

                if (exists) {
                    I18nTranslationEntity entity = repository
                        .findByTranslationKeyAndLanguage(row.translationKey(), lang)
                        .orElseThrow();
                    entity.setValue(row.value());
                    repository.save(entity);
                    updated++;
                    details.add(new ImportReportResponse.ImportRowResult(
                        row.translationKey(), lang,
                        ImportReportResponse.ImportRowResult.Status.UPDATED, "OK"));
                } else {
                    I18nTranslationEntity entity = new I18nTranslationEntity();
                    entity.setTranslationKey(row.translationKey());
                    entity.setLanguage(lang);
                    entity.setValue(row.value());
                    repository.save(entity);
                    created++;
                    details.add(new ImportReportResponse.ImportRowResult(
                        row.translationKey(), lang,
                        ImportReportResponse.ImportRowResult.Status.CREATED, "OK"));
                }
            } catch (Exception e) {
                failed++;
                details.add(new ImportReportResponse.ImportRowResult(
                    row.translationKey(), row.language(),
                    ImportReportResponse.ImportRowResult.Status.FAILED, e.getMessage()));
            }
        }

        if (!dryRun) {
            translationService.rebuildCache();
        }

        return new ImportReportResponse(
            dryRun, rows.size(), created, updated, skipped, failed, details);
    }

    private static String[] parseCsvLine(String line) {
        List<String> result = new ArrayList<>();
        boolean inQuotes = false;
        StringBuilder current = new StringBuilder();

        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (c == '"') {
                if (inQuotes && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                    current.append('"');
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (c == ',' && !inQuotes) {
                result.add(current.toString());
                current = new StringBuilder();
            } else {
                current.append(c);
            }
        }
        result.add(current.toString());

        return result.toArray(new String[0]);
    }
}
