package ru.ildar.schoolpoint.i18n.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.i18n.dto.*;
import ru.ildar.schoolpoint.i18n.service.*;

import java.io.IOException;
import java.util.List;

@RestController
@RequestMapping("/api/v1/translations")
public class TranslationAdminController {

    private final TranslationAdminService translationAdminService;
    private final TranslationExportService translationExportService;
    private final TranslationImportService translationImportService;
    private final TranslationCoverageService translationCoverageService;

    public TranslationAdminController(TranslationAdminService translationAdminService,
                                       TranslationExportService translationExportService,
                                       TranslationImportService translationImportService,
                                       TranslationCoverageService translationCoverageService) {
        this.translationAdminService = translationAdminService;
        this.translationExportService = translationExportService;
        this.translationImportService = translationImportService;
        this.translationCoverageService = translationCoverageService;
    }

    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_VIEW)")
    public ResponseEntity<List<TranslationResponse>> search(
            @RequestParam(required = false) String key,
            @RequestParam(required = false) String language,
            @RequestParam(required = false) String query) {
        return ResponseEntity.ok(translationAdminService.search(key, language, query));
    }

    @GetMapping("/{key}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_VIEW)")
    public ResponseEntity<TranslationResponse> getByKey(
            @PathVariable String key,
            @RequestParam(required = false) String language) {
        return ResponseEntity.ok(translationAdminService.getByKey(key, language));
    }

    @PostMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_EDIT)")
    public ResponseEntity<TranslationResponse> create(
            @Valid @RequestBody TranslationRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(translationAdminService.create(request, currentUser.userId()));
    }

    @PutMapping("/{key}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_EDIT)")
    public ResponseEntity<TranslationResponse> update(
            @PathVariable String key,
            @RequestParam(required = false) String language,
            @Valid @RequestBody TranslationUpdateRequest request,
            @AuthenticationPrincipal CurrentUser currentUser) {
        return ResponseEntity.ok(
            translationAdminService.update(key, language, request, currentUser.userId()));
    }

    @DeleteMapping("/{key}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_EDIT)")
    public ResponseEntity<Void> delete(
            @PathVariable String key,
            @RequestParam(required = false) String language) {
        if (language != null && !language.isBlank()) {
            translationAdminService.delete(key, language);
        } else {
            translationAdminService.deleteByKey(key);
        }
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/missing")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_VIEW)")
    public ResponseEntity<List<MissingTranslationResponse>> getMissing(
            @RequestParam(required = false) String language) {
        return ResponseEntity.ok(translationAdminService.getMissingTranslations(language));
    }

    @GetMapping("/languages")
    public ResponseEntity<List<LanguageInfoResponse>> getSupportedLanguages() {
        return ResponseEntity.ok(translationAdminService.getSupportedLanguages());
    }

    // ------------------------------------------------------------------
    // V25: Export
    // ------------------------------------------------------------------

    @GetMapping("/export/json")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_VIEW)")
    public ResponseEntity<byte[]> exportJson(
            @RequestParam(required = false) String language) {
        byte[] data = language != null && !language.isBlank()
            ? translationExportService.exportJson(language)
            : translationExportService.exportAllLanguagesJson();
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=translations.json")
            .contentType(MediaType.APPLICATION_JSON)
            .body(data);
    }

    @GetMapping("/export/csv")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_VIEW)")
    public ResponseEntity<byte[]> exportCsv(
            @RequestParam(required = false) String language) {
        byte[] data = language != null && !language.isBlank()
            ? translationExportService.exportCsv(language)
            : translationExportService.exportAllLanguagesCsv();
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=translations.csv")
            .contentType(MediaType.parseMediaType("text/csv"))
            .body(data);
    }

    @GetMapping("/export/xlsx")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_VIEW)")
    public ResponseEntity<byte[]> exportXlsx(
            @RequestParam(required = false) String language) {
        byte[] data = language != null && !language.isBlank()
            ? translationExportService.exportXlsx(language)
            : translationExportService.exportAllLanguagesXlsx();
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=translations.xlsx")
            .contentType(MediaType.parseMediaType(
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
            .body(data);
    }

    // ------------------------------------------------------------------
    // V25: Import
    // ------------------------------------------------------------------

    @PostMapping("/import/json")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_EDIT)")
    public ResponseEntity<ImportReportResponse> importJson(
            @RequestParam boolean dryRun,
            @RequestParam(defaultValue = "false") boolean overwrite,
            @RequestBody byte[] content) {
        return ResponseEntity.ok(
            translationImportService.importJson(content, dryRun, overwrite));
    }

    @PostMapping("/import/csv")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_EDIT)")
    public ResponseEntity<ImportReportResponse> importCsv(
            @RequestParam boolean dryRun,
            @RequestParam(defaultValue = "false") boolean overwrite,
            @RequestParam MultipartFile file) throws IOException {
        return ResponseEntity.ok(
            translationImportService.importCsv(file.getBytes(), dryRun, overwrite));
    }

    @PostMapping("/import/xlsx")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_EDIT)")
    public ResponseEntity<ImportReportResponse> importXlsx(
            @RequestParam boolean dryRun,
            @RequestParam(defaultValue = "false") boolean overwrite,
            @RequestParam MultipartFile file) throws IOException {
        return ResponseEntity.ok(
            translationImportService.importXlsx(file.getBytes(), dryRun, overwrite));
    }

    // ------------------------------------------------------------------
    // V26: Coverage report
    // ------------------------------------------------------------------

    @GetMapping("/coverage")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).SETTINGS_VIEW)")
    public ResponseEntity<CoverageReportResponse> getCoverage(
            @RequestParam(required = false) String language) {
        return ResponseEntity.ok(
            translationCoverageService.getCoverageReport(language));
    }
}
