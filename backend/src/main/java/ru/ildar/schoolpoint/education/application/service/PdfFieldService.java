package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseDocumentDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseFieldDto;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseFieldPersistencePort;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseFieldEntity;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Application service for managing PDF exercise fields and page structure.
 * <p>
 * Provides a bulk-replace strategy: within a single transaction all existing fields
 * for a document are deleted and replaced by the new list. Object-level authorization
 * mirrors the exercise-edit checks in {@link ExerciseCommandService}: school-context
 * scoping, DRAFT-owner enforcement, and system-exercise permission gating.
 */
@Service
@RequiredArgsConstructor
public class PdfFieldService {

    private final PdfExerciseDocumentPersistencePort pdfDocumentPort;
    private final PdfExerciseFieldPersistencePort pdfFieldPort;
    private final ExercisePersistencePort exercisePersistencePort;
    private final AssessmentQuestionRepository questionRepository;
    private final SchoolContext schoolContext;
    private final PermissionResolver permissionResolver;
    private final MediaAssetRepository mediaAssetRepository;
    private final MediaStorage mediaStorage;

    // ── Read ─────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public PdfExerciseDocumentDto getDocument(Long exerciseId, UUID documentId, Long currentUserId) {
        requireExerciseVisible(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        List<PdfExerciseFieldDto> fields = mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(document.getId()));
        return mapDocumentToDto(document, fields);
    }

    @Transactional(readOnly = true)
    public List<PdfExerciseDocumentDto> listDocuments(Long exerciseId, Long currentUserId) {
        requireExerciseVisible(exerciseId, currentUserId);
        List<PdfExerciseDocumentEntity> documents = pdfDocumentPort.findByExercise_IdAndIsDeletedFalse(exerciseId);
        return documents.stream()
                .map(doc -> {
                    List<PdfExerciseFieldDto> fields = mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(doc.getId()));
                    return mapDocumentToDto(doc, fields);
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PdfExerciseFieldDto> getFields(Long exerciseId, UUID documentId, Long currentUserId) {
        requireExerciseVisible(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        return mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(document.getId()));
    }

    // ── Write ────────────────────────────────────────────────────────────

    @Transactional
    public List<PdfExerciseFieldDto> bulkReplaceFields(Long exerciseId, UUID documentId,
                                                       List<PdfExerciseFieldDto> fields,
                                                       Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        validateFields(fields);

        pdfFieldPort.deleteByPdfDocumentId(document.getId());

        List<PdfExerciseFieldEntity> newEntities = fields.stream()
                .map(dto -> new PdfExerciseFieldEntity(
                        document,
                        dto.pageIndex(), dto.sortOrder(),
                        dto.x(), dto.y(), dto.width(), dto.height(),
                        dto.fieldType(), dto.name(), dto.required(), dto.readOnly(), dto.value(), dto.fontSize(), dto.textColor(),
                        dto.correctAnswers(), dto.caseSensitive(), dto.exactMatch()))
                .toList();

        List<PdfExerciseFieldEntity> saved = pdfFieldPort.saveAll(newEntities);
        return mapFieldsToDto(saved);
    }

    @Transactional
    public PdfExerciseDocumentDto createDocument(Long exerciseId, Long mediaAssetId, int pageCount,
                                                  List<Integer> sourcePageIndices, Long currentUserId) {
        return createDocument(exerciseId, mediaAssetId, pageCount, sourcePageIndices, null, currentUserId);
    }

    @Transactional
    public PdfExerciseDocumentDto createDocument(Long exerciseId, Long mediaAssetId, int pageCount,
                                                  List<Integer> sourcePageIndices, UUID questionId, Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        Exercise exercise = exercisePersistencePort.findByIdAndSchoolId(exerciseId, resolveSchoolId())
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + exerciseId));

        MediaAsset mediaAsset = mediaAssetRepository.findByIdAndIsDeletedFalse(mediaAssetId)
                .orElseThrow(() -> new NotFoundException("Media asset not found: " + mediaAssetId));

        PdfExerciseDocumentEntity document = new PdfExerciseDocumentEntity(
                exercise, mediaAsset, pageCount, currentUserId);

        if (sourcePageIndices != null && !sourcePageIndices.isEmpty()) {
            document.setSourcePageIndices(sourcePageIndices);
        }

        if (questionId != null) {
            QuestionEntity question = questionRepository.findById(questionId)
                    .orElseThrow(() -> new NotFoundException("Question not found: " + questionId));
            if (!question.getExercise().getId().equals(exerciseId)) {
                throw new BusinessException("Question does not belong to exercise " + exerciseId);
            }
            // Ensure not already linked
            pdfDocumentPort.findByQuestionIdAndIsDeletedFalse(questionId).ifPresent(existing -> {
                throw new BusinessException("Question already has a PDF document: " + questionId);
            });
            document.setQuestion(question);
        }

        PdfExerciseDocumentEntity saved = pdfDocumentPort.save(document);
        return mapDocumentToDto(saved, List.of());
    }

    @Transactional
    public void softDeleteByQuestionId(UUID questionId, Long currentUserId) {
        pdfDocumentPort.findByQuestionIdAndIsDeletedFalse(questionId).ifPresent(doc -> {
            doc.markDeleted(currentUserId);
            pdfDocumentPort.save(doc);
        });
    }

    @Transactional
    public PdfExerciseDocumentDto updateSourcePageIndices(Long exerciseId, UUID documentId,
                                                           List<Integer> sourcePageIndices, Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);

        // Capture the OLD effective indices before updating
        List<Integer> oldEffectiveIndices = document.getEffectiveSourcePageIndices();

        document.setSourcePageIndices(sourcePageIndices);
        pdfDocumentPort.save(document);

        // Compute the NEW effective indices after update
        List<Integer> newEffectiveIndices = document.getEffectiveSourcePageIndices();

        // Delete fields on pages that were removed
        List<Integer> removedPages = oldEffectiveIndices.stream()
                .filter(idx -> !newEffectiveIndices.contains(idx))
                .toList();
        if (!removedPages.isEmpty()) {
            pdfFieldPort.deleteByPdfDocumentIdAndPageIndexIn(document.getId(), removedPages);
        }

        List<PdfExerciseFieldDto> fields = mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(document.getId()));
        return mapDocumentToDto(document, fields);
    }

    /**
     * Deletes a page from the exercise's working representation.
     * <p>
     * Removes the page index from the document's source page mapping and deletes
     * all fields on that page. The original uploaded PDF remains untouched.
     *
     * @param exerciseId     the owning exercise
     * @param documentId     the PDF exercise document
     * @param sourcePageIndex the 0-based index of the source PDF page to remove
     * @param currentUserId  the authenticated user
     * @return the updated document DTO
     */
    @Transactional
    public PdfExerciseDocumentDto deletePage(Long exerciseId, UUID documentId,
                                             int sourcePageIndex, Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);

        List<Integer> effectiveIndices = document.getEffectiveSourcePageIndices();
        if (!effectiveIndices.contains(sourcePageIndex)) {
            throw new BusinessException("Source page " + sourcePageIndex + " is not part of this exercise");
        }

        if (effectiveIndices.size() <= 1) {
            throw new BusinessException("Cannot delete the last remaining page");
        }

        // Remove from the source page mapping
        List<Integer> updatedIndices = new ArrayList<>(effectiveIndices);
        updatedIndices.remove(Integer.valueOf(sourcePageIndex));
        document.setSourcePageIndices(updatedIndices);
        pdfDocumentPort.save(document);

        // Delete fields on the removed page
        pdfFieldPort.deleteByPdfDocumentIdAndPageIndexIn(document.getId(), List.of(sourcePageIndex));

        // Return updated document
        List<PdfExerciseFieldDto> fields = mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(document.getId()));
        return mapDocumentToDto(document, fields);
    }

    @Transactional
    public PdfExerciseDocumentDto updateDocumentFile(Long exerciseId, UUID documentId,
                                                     Long mediaAssetId, int pageCount,
                                                     List<Integer> sourcePageIndices, Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        MediaAsset newAsset = mediaAssetRepository.findByIdAndIsDeletedFalse(mediaAssetId)
                .orElseThrow(() -> new NotFoundException("Media asset not found: " + mediaAssetId));
        document.updateFile(newAsset, pageCount, currentUserId);
        if (sourcePageIndices != null) {
            document.setSourcePageIndices(sourcePageIndices);
        }
        PdfExerciseDocumentEntity saved = pdfDocumentPort.save(document);
        // Cleanup fields that now refer to non-existent pages (if pageCount reduced)
        // For add-pages case, no removal needed.
        List<PdfExerciseFieldDto> fields = mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(saved.getId()));
        return mapDocumentToDto(saved, fields);
    }

    @Transactional(readOnly = true)
    public byte[] getDocumentFile(Long exerciseId, UUID documentId, Long currentUserId) {
        requireExerciseVisible(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        MediaAsset asset = document.getMediaAsset();
        try (InputStream is = mediaStorage.open(asset.getStorageKey())) {
            return is.readAllBytes();
        } catch (IOException e) {
            throw new BusinessException("Failed to read PDF file", e);
        }
    }

    // ── Authorization ────────────────────────────────────────────────────

    private Exercise requireExerciseVisible(Long exerciseId, Long currentUserId) {
        Long schoolId = resolveSchoolId();
        return exercisePersistencePort.findByIdAndSchoolIdVisible(exerciseId, schoolId, currentUserId)
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + exerciseId));
    }

    private Exercise requireExerciseEditable(Long exerciseId, Long userId) {
        Long schoolId = resolveSchoolId();
        Exercise exercise = exercisePersistencePort.findByIdAndSchoolId(exerciseId, schoolId)
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + exerciseId));

        if (exercise.getSchoolId() == null) {
            if (!canEditSystemExercises()) {
                throw new AccessDeniedException("System exercises are read-only");
            }
            return exercise;
        }

        if (exercise.getStatus() == ExerciseStatus.DRAFT) {
            if (!exercise.getCreatedBy().equals(userId)) {
                throw new AccessDeniedException("Draft exercises can only be modified by their owner");
            }
        }
        return exercise;
    }

    private boolean canEditSystemExercises() {
        return permissionResolver.hasAnyPermission(
                PermissionCode.EXERCISE_SYSTEM_EDIT,
                PermissionCode.SYSTEM_ADMIN_EDIT);
    }

    private Long resolveSchoolId() {
        return schoolContext.getCurrent()
                .map(ctx -> ctx.id())
                .orElse(null);
    }

    // ── Document lookup ──────────────────────────────────────────────────

    private PdfExerciseDocumentEntity requireDocumentInExercise(Long exerciseId, UUID documentId) {
        PdfExerciseDocumentEntity doc = pdfDocumentPort.findByIdAndExerciseIdAndIsDeletedFalse(documentId, exerciseId)
                .orElseThrow(() -> new NotFoundException(
                        "PDF document not found: " + documentId + " in exercise " + exerciseId));
        // Lifecycle: if linked question is soft-deleted, document is considered deleted as well
        if (doc.getQuestion() != null && Boolean.TRUE.equals(doc.getQuestion().getIsDeleted())) {
            throw new NotFoundException(
                    "PDF document not found: " + documentId + " in exercise " + exerciseId);
        }
        return doc;
    }

    // ── Validation ───────────────────────────────────────────────────────

    private void validateFields(List<PdfExerciseFieldDto> fields) {
        if (fields == null) {
            return;
        }
        for (PdfExerciseFieldDto field : fields) {
            if (field.fieldType() == null || field.fieldType().isBlank()) {
                throw new BusinessException("fieldType must not be blank");
            }
        }
    }

    @Transactional
    public PdfExerciseDocumentDto updateDocumentTitle(Long exerciseId, UUID documentId,
                                                      String rawTitle, Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        String trimmed = rawTitle == null ? "" : rawTitle.trim();
        if (trimmed.isEmpty()) {
            throw new BusinessException("title must not be blank");
        }
        if (trimmed.length() > 255) {
            throw new BusinessException("title must be at most 255 characters");
        }
        try {
            document.updateTitle(trimmed, currentUserId);
        } catch (IllegalArgumentException e) {
            throw new BusinessException(e.getMessage());
        }
        PdfExerciseDocumentEntity saved = pdfDocumentPort.save(document);
        List<PdfExerciseFieldDto> fields = mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(saved.getId()));
        return mapDocumentToDto(saved, fields);
    }

    // ── Mapping ──────────────────────────────────────────────────────────

    private PdfExerciseDocumentDto mapDocumentToDto(PdfExerciseDocumentEntity document,
                                                     List<PdfExerciseFieldDto> fields) {
        UUID questionId = document.getQuestion() != null ? document.getQuestion().getId() : null;
        return new PdfExerciseDocumentDto(
                document.getId(),
                document.getExercise().getId(),
                document.getMediaAsset().getId(),
                document.getPageCount(),
                document.getEffectiveSourcePageIndices(),
                fields,
                questionId,
                document.getEffectiveTitle());
    }

    private List<PdfExerciseFieldDto> mapFieldsToDto(List<PdfExerciseFieldEntity> entities) {
        return entities.stream().map(this::fieldEntityToDto).toList();
    }

    private PdfExerciseFieldDto fieldEntityToDto(PdfExerciseFieldEntity e) {
        return new PdfExerciseFieldDto(
                e.getId(),
                e.getPageIndex(),
                e.getSortOrder(),
                e.getX(),
                e.getY(),
                e.getWidth(),
                e.getHeight(),
                e.getFieldType(),
                e.getName(),
                e.getRequired(),
                e.getReadOnly(),
                e.getValue(),
                e.getFontSize(),
                e.getTextColor(),
                e.getCorrectAnswers(),
                e.getCaseSensitive(),
                e.getExactMatch());
    }
}