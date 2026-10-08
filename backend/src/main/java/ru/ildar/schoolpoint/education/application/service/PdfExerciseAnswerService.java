package ru.ildar.schoolpoint.education.application.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseAnswerResult;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfFieldAnswerStatus;
import ru.ildar.schoolpoint.education.application.dto.pdf.StudentPdfExerciseDocumentDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.StudentPdfExerciseFieldDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.SubmitPdfExerciseAnswersRequest;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseAttemptPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseFieldPersistencePort;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseAttemptEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseFieldEntity;

/**
 * Student-поток интерактивных PDF/IMAGE-упражнений: student-safe выдача
 * полей и проверка ответов с persist попытки.
 *
 * <p>Правила (зеркало INPUT-паттерна из {@code InputQuestionAnswerService}):
 * <ul>
 *   <li>Отвечать можно только на PUBLISHED упражнение, иначе 409.</li>
 *   <li>Ключи answers должны точно совпадать с id оцениваемых (не readOnly)
 *       полей документа (лишний/пропущенный → 400).</li>
 *   <li>TEXT: сверка с {@code correctAnswers} (JSON-массив) с учетом
 *       {@code caseSensitive}/{@code exactMatch}; пустой эталон → NOT_EVALUATED.</li>
 *   <li>CHECKBOX: эталон {@code ["true"]} = «должен быть отмечен»; пустой
 *       эталон → NOT_EVALUATED.</li>
 *   <li>TRUE_FALSE: канонический ответ — строки {@code "T"} / {@code "F"} /
 *       {@code ""} (пусто = не отвечено); legacy {@code Boolean} и строки
 *       {@code "true"/"false"} нормализуются ({@code true}→T, {@code false}→F);
 *       сверка с эталоном без учета регистра; пустой эталон → NOT_EVALUATED.</li>
 *   <li>Баллы: {@code round(maxPoints * correctCount / evaluableCount)},
 *       где maxPoints = basePoints упражнения или число оцениваемых полей.</li>
 *   <li>Попытка сохраняется со снапшотом эталонов, studentId — из контекста,
 *       подделка невозможна (studentId берется от вызывающего кода, не из тела).</li>
 * </ul>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PdfExerciseAnswerService {

    private final PdfExerciseDocumentPersistencePort pdfDocumentPort;
    private final PdfExerciseFieldPersistencePort pdfFieldPort;
    private final PdfExerciseAttemptPersistencePort pdfAttemptPort;
    private final ExercisePersistencePort exercisePersistencePort;
    private final SchoolContext schoolContext;
    private final ObjectMapper objectMapper;

    @Transactional(readOnly = true)
    public List<StudentPdfExerciseDocumentDto> listStudentDocuments(Long exerciseId, Long currentUserId) {
        Exercise exercise = requireExerciseVisible(exerciseId, currentUserId);
        List<PdfExerciseDocumentEntity> documents =
                pdfDocumentPort.findByExercise_IdAndIsDeletedFalse(exercise.getId());
        return documents.stream()
                .filter(doc -> doc.getQuestion() == null
                        || !Boolean.TRUE.equals(doc.getQuestion().getIsDeleted()))
                .map(doc -> toStudentDto(doc,
                        pdfFieldPort.findByPdfDocumentId(doc.getId())))
                .toList();
    }

    @Transactional
    public PdfExerciseAnswerResult submitAnswers(Long exerciseId, UUID documentId,
                                                 SubmitPdfExerciseAnswersRequest request,
                                                 Long currentUserId) {
        if (!request.documentId().equals(documentId)) {
            throw new BusinessException("documentId in path must match documentId in body");
        }
        Exercise exercise = requireExerciseVisible(exerciseId, currentUserId);
        if (exercise.getStatus() != ExerciseStatus.PUBLISHED) {
            throw new ConflictException(
                    "Only PUBLISHED exercises can be answered, but status is " + exercise.getStatus(),
                    "EXERCISE_NOT_PUBLISHED");
        }
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        List<PdfExerciseFieldEntity> fields = pdfFieldPort.findByPdfDocumentId(document.getId());
        List<PdfExerciseFieldEntity> gradable = fields.stream()
                .filter(f -> !Boolean.TRUE.equals(f.getReadOnly()))
                .toList();
        if (gradable.isEmpty()) {
            throw new BusinessException("Document contains no answerable fields");
        }

        Map<String, PdfExerciseFieldEntity> byId = new LinkedHashMap<>();
        for (PdfExerciseFieldEntity f : gradable) {
            byId.put(f.getId().toString(), f);
        }
        if (!byId.keySet().equals(request.answers().keySet())) {
            throw new BusinessException(
                    "Submitted field ids must exactly match document field ids. "
                            + "Expected: " + byId.keySet() + ", submitted: " + request.answers().keySet());
        }

        Map<String, PdfFieldAnswerStatus> statuses = new LinkedHashMap<>();
        int evaluable = 0;
        int correctCount = 0;
        for (PdfExerciseFieldEntity field : gradable) {
            List<String> reference = parseCorrectAnswers(field);
            if (reference.isEmpty()) {
                statuses.put(field.getId().toString(), PdfFieldAnswerStatus.NOT_EVALUATED);
                continue;
            }
            evaluable++;
            boolean ok = checkField(field, reference, request.answers().get(field.getId().toString()));
            statuses.put(field.getId().toString(),
                    ok ? PdfFieldAnswerStatus.CORRECT : PdfFieldAnswerStatus.INCORRECT);
            if (ok) {
                correctCount++;
            }
        }

        boolean evaluated = evaluable > 0;
        int maxPoints = exercise.getBasePoints() != null && exercise.getBasePoints() > 0
                ? exercise.getBasePoints()
                : evaluable;
        Boolean attemptCorrect = evaluated ? correctCount == evaluable : null;
        Integer earnedPoints = evaluated ? score(maxPoints, correctCount, evaluable) : null;

        PdfExerciseAttemptEntity attempt = new PdfExerciseAttemptEntity(
                currentUserId,
                document.getId(),
                writeJson(request.answers()),
                writeJson(buildSnapshot(gradable)),
                attemptCorrect,
                earnedPoints);
        pdfAttemptPort.save(attempt);

        log.debug("Student {} answered pdf document {}: {}/{} correct, {} points",
                currentUserId, document.getId(), correctCount, evaluable, earnedPoints);

        return new PdfExerciseAnswerResult(
                attempt.getId(),
                document.getId(),
                evaluated ? "EVALUATED" : "NOT_EVALUATED",
                statuses,
                attemptCorrect,
                earnedPoints,
                maxPoints);
    }

    // ── Grading ──────────────────────────────────────────────────────────

    private boolean checkField(PdfExerciseFieldEntity field, List<String> reference, Object submitted) {
        if ("CHECKBOX".equalsIgnoreCase(field.getFieldType())) {
            return checkCheckbox(reference, submitted, field.getId().toString());
        }
        if ("TRUE_FALSE".equalsIgnoreCase(field.getFieldType())) {
            return checkTrueFalse(reference, submitted, field.getId().toString());
        }
        return checkText(reference, submitted, field, field.getId().toString());
    }

    private boolean checkText(List<String> reference, Object submitted,
                              PdfExerciseFieldEntity field, String fieldId) {
        if (!(submitted instanceof String text)) {
            throw new BusinessException(
                    "TEXT field '" + fieldId + "' must be answered with a string");
        }
        boolean caseSensitive = Boolean.TRUE.equals(field.getCaseSensitive());
        boolean exactMatch = Boolean.TRUE.equals(field.getExactMatch());
        String candidate = normalize(text, caseSensitive);
        for (String variant : reference) {
            String expected = normalize(variant, caseSensitive);
            if (exactMatch ? candidate.equals(expected) : candidate.contains(expected)) {
                return true;
            }
        }
        return false;
    }

    private boolean checkCheckbox(List<String> reference, Object submitted, String fieldId) {
        boolean expected = reference.stream()
                .anyMatch(v -> v != null && v.trim().equalsIgnoreCase("true"));
        boolean actual;
        if (submitted instanceof Boolean b) {
            actual = b;
        } else if (submitted instanceof String s
                && (s.trim().equalsIgnoreCase("true") || s.trim().equalsIgnoreCase("false"))) {
            actual = Boolean.parseBoolean(s.trim());
        } else {
            throw new BusinessException(
                    "CHECKBOX field '" + fieldId + "' must be answered with a boolean");
        }
        return actual == expected;
    }

    /**
     * TRUE_FALSE grading. Canonical answers are {@code "T"} / {@code "F"} /
     * {@code ""} (empty = unanswered, graded as a plain wrong value unless the
     * reference itself is empty — which is handled upstream as NOT_EVALUATED).
     * Legacy booleans and {@code "true"/"false"} strings are normalized for
     * backward compatibility. Comparison is case-insensitive by design: the
     * domain is two single letters, not free text.
     */
    private boolean checkTrueFalse(List<String> reference, Object submitted, String fieldId) {
        String actual = normalizeTrueFalseAnswer(submitted, fieldId);
        for (String variant : reference) {
            if (variant != null && normalizeTrueFalseReference(variant).equalsIgnoreCase(actual)) {
                return true;
            }
        }
        return false;
    }

    private String normalizeTrueFalseReference(String variant) {
        String t = variant.trim();
        if (t.equalsIgnoreCase("true")) {
            return "T";
        }
        if (t.equalsIgnoreCase("false")) {
            return "F";
        }
        return t;
    }

    private String normalizeTrueFalseAnswer(Object submitted, String fieldId) {
        if (submitted == null) {
            return "";
        }
        if (submitted instanceof Boolean b) {
            return b ? "T" : "F";
        }
        if (submitted instanceof String s) {
            String t = s.trim();
            if (t.isEmpty() || t.equalsIgnoreCase("T") || t.equalsIgnoreCase("F")) {
                return t.toUpperCase();
            }
            if (t.equalsIgnoreCase("true")) {
                return "T";
            }
            if (t.equalsIgnoreCase("false")) {
                return "F";
            }
        }
        throw new BusinessException(
                "TRUE_FALSE field '" + fieldId + "' must be answered with \"T\", \"F\" or empty");
    }

    private String normalize(String value, boolean caseSensitive) {
        String trimmed = value == null ? "" : value.trim();
        return caseSensitive ? trimmed : trimmed.toLowerCase();
    }

    private List<String> parseCorrectAnswers(PdfExerciseFieldEntity field) {
        String raw = field.getCorrectAnswers();
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        try {
            List<String> parsed = objectMapper.readValue(raw, new TypeReference<>() {
            });
            List<String> cleaned = new ArrayList<>();
            for (String v : parsed) {
                if (v != null && !v.isBlank()) {
                    cleaned.add(v);
                }
            }
            return cleaned;
        } catch (JsonProcessingException | IllegalArgumentException e) {
            log.warn("Ignoring malformed correct_answers of field {}: {}", field.getId(), e.getMessage());
            return List.of();
        }
    }

    private List<Map<String, Object>> buildSnapshot(List<PdfExerciseFieldEntity> fields) {
        List<Map<String, Object>> snapshot = new ArrayList<>();
        for (PdfExerciseFieldEntity f : fields) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("id", f.getId().toString());
            entry.put("fieldType", f.getFieldType());
            entry.put("correctAnswers", parseCorrectAnswers(f));
            entry.put("caseSensitive", f.getCaseSensitive());
            entry.put("exactMatch", f.getExactMatch());
            snapshot.add(entry);
        }
        return snapshot;
    }

    static int score(int points, int correctCount, int totalInputs) {
        if (points <= 0 || totalInputs <= 0) {
            return 0;
        }
        return (int) Math.round((double) points * correctCount / totalInputs);
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize answer payload", e);
        }
    }

    // ── Mapping ──────────────────────────────────────────────────────────

    private StudentPdfExerciseDocumentDto toStudentDto(PdfExerciseDocumentEntity document,
                                                       List<PdfExerciseFieldEntity> fields) {
        return new StudentPdfExerciseDocumentDto(
                document.getId(),
                document.getExercise().getId(),
                document.getPageCount(),
                document.getEffectiveSourcePageIndices(),
                document.getEffectiveTitle(),
                document.getSourceType(),
                document.getImageWidth(),
                document.getImageHeight(),
                fields.stream().map(f -> new StudentPdfExerciseFieldDto(
                        f.getId(),
                        f.getPageIndex(),
                        f.getSortOrder(),
                        f.getX(),
                        f.getY(),
                        f.getWidth(),
                        f.getHeight(),
                        f.getFieldType(),
                        f.getName(),
                        f.getRequired(),
                        f.getReadOnly(),
                        f.getFontSize(),
                        f.getTextColor())).toList());
    }

    // ── Authorization ────────────────────────────────────────────────────

    private Exercise requireExerciseVisible(Long exerciseId, Long currentUserId) {
        Long schoolId = resolveSchoolId();
        return exercisePersistencePort.findByIdAndSchoolIdVisible(exerciseId, schoolId, currentUserId)
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + exerciseId));
    }

    private PdfExerciseDocumentEntity requireDocumentInExercise(Long exerciseId, UUID documentId) {
        PdfExerciseDocumentEntity doc =
                pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(documentId, exerciseId)
                        .orElseThrow(() -> new NotFoundException(
                                "PDF document not found: " + documentId + " in exercise " + exerciseId));
        if (doc.getQuestion() != null && Boolean.TRUE.equals(doc.getQuestion().getIsDeleted())) {
            throw new NotFoundException(
                    "PDF document not found: " + documentId + " in exercise " + exerciseId);
        }
        return doc;
    }

    private Long resolveSchoolId() {
        return schoolContext.getCurrent()
                .map(ctx -> ctx.id())
                .orElse(null);
    }
}
