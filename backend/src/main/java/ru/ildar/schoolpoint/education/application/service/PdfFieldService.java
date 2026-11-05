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
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseAnnotationDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseDocumentDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseFieldDto;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseAnnotationPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseDocumentPersistencePort;
import ru.ildar.schoolpoint.education.application.port.out.PdfExerciseFieldPersistencePort;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.document.BlockAssetTypes;
import ru.ildar.schoolpoint.education.domain.document.BlockType;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseAnnotationEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseDocumentEntity;
import ru.ildar.schoolpoint.education.domain.model.pdf.PdfExerciseFieldEntity;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.StringAuditDetails;
import ru.ildar.schoolpoint.media.application.service.MediaStorage;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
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
    private final PdfExerciseAnnotationPersistencePort pdfAnnotationPort;
    private final ExercisePersistencePort exercisePersistencePort;
    private final AssessmentQuestionRepository questionRepository;
    private final SchoolContext schoolContext;
    private final PermissionResolver permissionResolver;
    private final MediaAssetRepository mediaAssetRepository;
    private final MediaStorage mediaStorage;
    private final Audit audit;

    // ── Read ─────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public PdfExerciseDocumentDto getDocument(Long exerciseId, UUID documentId, Long currentUserId) {
        requireExerciseVisible(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        List<PdfExerciseFieldDto> fields = mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(document.getId()));
        List<PdfExerciseAnnotationDto> annotations = mapAnnotationsToDto(pdfAnnotationPort.findByPdfDocumentId(document.getId()));
        return mapDocumentToDto(document, fields, annotations);
    }

    @Transactional(readOnly = true)
    public List<PdfExerciseDocumentDto> listDocuments(Long exerciseId, Long currentUserId) {
        requireExerciseVisible(exerciseId, currentUserId);
        List<PdfExerciseDocumentEntity> documents = pdfDocumentPort.findByExerciseIdIncludingDeleted(exerciseId);
        return documents.stream()
                .map(doc -> {
                    List<PdfExerciseFieldDto> fields = mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(doc.getId()));
                    List<PdfExerciseAnnotationDto> annotations = mapAnnotationsToDto(pdfAnnotationPort.findByPdfDocumentId(doc.getId()));
                    return mapDocumentToDto(doc, fields, annotations);
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PdfExerciseFieldDto> getFields(Long exerciseId, UUID documentId, Long currentUserId) {
        requireExerciseVisible(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        return mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(document.getId()));
    }

    @Transactional(readOnly = true)
    public List<PdfExerciseAnnotationDto> getAnnotations(Long exerciseId, UUID documentId, Long currentUserId) {
        requireExerciseVisible(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        return mapAnnotationsToDto(pdfAnnotationPort.findByPdfDocumentId(document.getId()));
    }

    // ── Write ────────────────────────────────────────────────────────────

    @Transactional
    public List<PdfExerciseFieldDto> bulkReplaceFields(Long exerciseId, UUID documentId,
                                                       List<PdfExerciseFieldDto> fields,
                                                       Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        validateFields(fields);
        if (document.isImage()) {
            for (PdfExerciseFieldDto field : fields) {
                if (field.pageIndex() != 0) {
                    throw new BusinessException("Image documents support only pageIndex 0");
                }
            }
        }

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
    public List<PdfExerciseAnnotationDto> bulkReplaceAnnotations(Long exerciseId, UUID documentId,
                                                                List<PdfExerciseAnnotationDto> annotations,
                                                                Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        validateAnnotations(annotations);
        pdfAnnotationPort.deleteByPdfDocumentId(document.getId());
        List<PdfExerciseAnnotationEntity> newEntities = annotations.stream()
                .map(dto -> new PdfExerciseAnnotationEntity(
                        document,
                        dto.pageIndex(), dto.sortOrder(),
                        dto.type(), dto.color(), dto.opacity(), dto.width(),
                        dto.points(), dto.rects(), dto.textContent(), dto.fontSize()))
                .toList();
        List<PdfExerciseAnnotationEntity> saved = pdfAnnotationPort.saveAll(newEntities);
        return mapAnnotationsToDto(saved);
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

        MediaAsset mediaAsset = mediaAssetRepository.findByIdWithLock(mediaAssetId)
                .orElseThrow(() -> new NotFoundException("Media asset not found: " + mediaAssetId));
        if (mediaAsset.isDeleted()) {
            throw new NotFoundException("Media asset not found: " + mediaAssetId);
        }
        requireCompatibleAsset(mediaAsset, BlockType.PDF);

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
        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_ATTACHED,
                        "MEDIA_ASSET", String.valueOf(mediaAsset.getId()), mediaAsset.getOriginalName(),
                        new StringAuditDetails("{\"linkType\":\"PDF_DOCUMENT\",\"targetEntityId\":\"" + exerciseId + "\"}"))
                .by(currentUserId, null, null, null)
                .commit();
        return mapDocumentToDto(saved, List.of());
    }

    /**
     * Creates an IMAGE exercise document (Phase 9 M1).
     * <p>
     * Dimensions are authoritative server-side values (derived from the stored
     * bytes, never trusted from the client). The media asset must be an image
     * (MIME {@code image/*}); {@code pageCount} is always normalized to 1.
     */
    @Transactional
    public PdfExerciseDocumentDto createImageDocument(Long exerciseId, Long mediaAssetId,
                                                      int imageWidth, int imageHeight,
                                                      UUID questionId, Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        Exercise exercise = exercisePersistencePort.findByIdAndSchoolId(exerciseId, resolveSchoolId())
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + exerciseId));

        MediaAsset mediaAsset = mediaAssetRepository.findByIdWithLock(mediaAssetId)
                .orElseThrow(() -> new NotFoundException("Media asset not found: " + mediaAssetId));
        if (mediaAsset.isDeleted()) {
            throw new NotFoundException("Media asset not found: " + mediaAssetId);
        }
        requireCompatibleAsset(mediaAsset, BlockType.IMAGE);
        if (mediaAsset.getMimeType() == null || !mediaAsset.getMimeType().startsWith("image/")) {
            throw new BusinessException("Media asset is not an image: " + mediaAssetId);
        }
        if (imageWidth <= 0 || imageHeight <= 0) {
            throw new BusinessException("Image dimensions must be positive");
        }

        PdfExerciseDocumentEntity document = new PdfExerciseDocumentEntity(
                exercise, mediaAsset, 1, currentUserId);
        try {
            document.configureImageSource(imageWidth, imageHeight);
        } catch (IllegalArgumentException e) {
            throw new BusinessException(e.getMessage());
        }

        if (questionId != null) {
            QuestionEntity question = questionRepository.findById(questionId)
                    .orElseThrow(() -> new NotFoundException("Question not found: " + questionId));
            if (!question.getExercise().getId().equals(exerciseId)) {
                throw new BusinessException("Question does not belong to exercise " + exerciseId);
            }
            pdfDocumentPort.findByQuestionIdAndIsDeletedFalse(questionId).ifPresent(existing -> {
                throw new BusinessException("Question already has a document: " + questionId);
            });
            document.setQuestion(question);
        }

        PdfExerciseDocumentEntity saved = pdfDocumentPort.save(document);
        audit.record()
                .custom(AuditEventType.MEDIA_ASSET_ATTACHED,
                        "MEDIA_ASSET", String.valueOf(mediaAsset.getId()), mediaAsset.getOriginalName(),
                        new StringAuditDetails("{\"linkType\":\"PDF_DOCUMENT\",\"targetEntityId\":\"" + exerciseId + "\"}"))
                .by(currentUserId, null, null, null)
                .commit();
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
        if (document.isImage()) {
            throw new BusinessException("Image documents have a single page; source pages cannot be changed");
        }

        // Capture the OLD effective indices before updating
        List<Integer> oldEffectiveIndices = document.getEffectiveSourcePageIndices();

        document.setSourcePageIndices(sourcePageIndices);
        pdfDocumentPort.save(document);

        // Compute the NEW effective indices after update
        List<Integer> newEffectiveIndices = document.getEffectiveSourcePageIndices();

        // Delete fields+annotations on pages that were removed
        List<Integer> removedPages = oldEffectiveIndices.stream()
                .filter(idx -> !newEffectiveIndices.contains(idx))
                .toList();
        if (!removedPages.isEmpty()) {
            pdfFieldPort.deleteByPdfDocumentIdAndPageIndexIn(document.getId(), removedPages);
            pdfAnnotationPort.deleteByPdfDocumentIdAndPageIndexIn(document.getId(), removedPages);
        }

        List<PdfExerciseFieldDto> fields = mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(document.getId()));
        List<PdfExerciseAnnotationDto> annotations = mapAnnotationsToDto(pdfAnnotationPort.findByPdfDocumentId(document.getId()));
        return mapDocumentToDto(document, fields, annotations);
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
        if (document.isImage()) {
            throw new BusinessException("Image documents have a single page; pages cannot be deleted");
        }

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

        // Delete fields+annotations on the removed page
        pdfFieldPort.deleteByPdfDocumentIdAndPageIndexIn(document.getId(), List.of(sourcePageIndex));
        pdfAnnotationPort.deleteByPdfDocumentIdAndPageIndexIn(document.getId(), List.of(sourcePageIndex));

        // Return updated document
        List<PdfExerciseFieldDto> fields = mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(document.getId()));
        List<PdfExerciseAnnotationDto> annotations = mapAnnotationsToDto(pdfAnnotationPort.findByPdfDocumentId(document.getId()));
        return mapDocumentToDto(document, fields, annotations);
    }

    @Transactional
    public PdfExerciseDocumentDto updateDocumentFile(Long exerciseId, UUID documentId,
                                                     Long mediaAssetId, int pageCount,
                                                     List<Integer> sourcePageIndices, Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        if (document.isImage()) {
            throw new BusinessException("Use the image file endpoint for IMAGE documents");
        }
        MediaAsset newAsset = mediaAssetRepository.findByIdWithLock(mediaAssetId)
                .orElseThrow(() -> new NotFoundException("Media asset not found: " + mediaAssetId));
        if (newAsset.isDeleted()) {
            throw new NotFoundException("Media asset not found: " + mediaAssetId);
        }
        requireCompatibleAsset(newAsset, BlockType.PDF);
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

    /**
     * Replaces the binary of an IMAGE document (Phase 9 M1).
     * Dimensions are authoritative server-side values derived from the new bytes.
     */
    @Transactional
    public PdfExerciseDocumentDto updateImageDocumentFile(Long exerciseId, UUID documentId,
                                                          Long mediaAssetId, int imageWidth, int imageHeight,
                                                          Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        if (!document.isImage()) {
            throw new BusinessException("Use the PDF file endpoint for PDF documents");
        }
        MediaAsset newAsset = mediaAssetRepository.findByIdWithLock(mediaAssetId)
                .orElseThrow(() -> new NotFoundException("Media asset not found: " + mediaAssetId));
        if (newAsset.isDeleted()) {
            throw new NotFoundException("Media asset not found: " + mediaAssetId);
        }
        requireCompatibleAsset(newAsset, BlockType.IMAGE);
        if (newAsset.getMimeType() == null || !newAsset.getMimeType().startsWith("image/")) {
            throw new BusinessException("Media asset is not an image: " + mediaAssetId);
        }
        try {
            document.updateImageFile(newAsset, imageWidth, imageHeight, currentUserId);
        } catch (IllegalArgumentException | IllegalStateException e) {
            throw new BusinessException(e.getMessage());
        }
        PdfExerciseDocumentEntity saved = pdfDocumentPort.save(document);
        List<PdfExerciseFieldDto> fields = mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(saved.getId()));
        return mapDocumentToDto(saved, fields);
    }

    @Transactional(readOnly = true)
    public byte[] getDocumentFile(Long exerciseId, UUID documentId, Long currentUserId) {
        return getDocumentDownload(exerciseId, documentId, currentUserId).bytes();
    }

    /**
     * File download with content metadata (Phase 9 M1).
     * IMAGE documents stream the original image bytes with the stored MIME type;
     * PDF documents keep the previous behavior.
     */
    public record DocumentDownload(byte[] bytes, String contentType, String filename) {
    }

    @Transactional(readOnly = true)
    public DocumentDownload getDocumentDownload(Long exerciseId, UUID documentId, Long currentUserId) {
        requireExerciseVisible(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        MediaAsset asset = document.getMediaAsset();
        final byte[] bytes;
        try (InputStream is = mediaStorage.open(asset.getStorageKey())) {
            bytes = is.readAllBytes();
        } catch (IOException e) {
            throw new BusinessException("Failed to read document file", e);
        }
        if (document.isImage()) {
            String contentType = asset.getMimeType() != null ? asset.getMimeType() : "image/png";
            String filename = asset.getOriginalName() != null ? asset.getOriginalName() : "image";
            return new DocumentDownload(bytes, contentType, filename);
        }
        return new DocumentDownload(bytes, "application/pdf", "document.pdf");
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

    /**
     * Canonical Exercise asset integrity (Phase 5.6).
     * <p>
     * Every media reference of an Exercise document must satisfy, before the
     * document is persisted:
     * <ol>
     *   <li>ownership/context: Exercise media is explicitly NOT owned by any
     *       lesson (V178) — all product flows link freshly uploaded lesson-less
     *       assets, and no authorization model for cross-context sharing exists.
     *       Lesson-bound assets are therefore rejected;</li>
     *   <li>type: the persisted {@code MediaAsset.assetType} must match the
     *       expected type from the canonical {@link BlockAssetTypes} mapping
     *       (PDF document → FILE, IMAGE document → IMAGE), so the Lesson and
     *       Exercise invariants cannot diverge. PDF stays FILE — no PDF
     *       AssetType is introduced.</li>
     * </ol>
     * Existing MIME-prefix checks on the IMAGE paths stay as additional
     * defense; {@code AssetType} is the canonical domain invariant.
     */
    private static void requireCompatibleAsset(MediaAsset asset, BlockType documentBlockType) {
        if (asset.getLesson() != null) {
            throw new BusinessException("Media asset " + asset.getId()
                    + " is owned by a lesson and cannot be linked to an exercise");
        }
        AssetType expected = BlockAssetTypes.expectedFor(documentBlockType)
                .orElseThrow(() -> new IllegalStateException(
                        "No expected asset type for block type: " + documentBlockType));
        if (asset.getAssetType() != expected) {
            throw new BusinessException("Media asset type " + asset.getAssetType()
                    + " is incompatible with " + documentBlockType + " exercise document; expected "
                    + expected + " (media asset id " + asset.getId() + ").");
        }
    }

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

    private void validateAnnotations(List<PdfExerciseAnnotationDto> annotations) {
        if (annotations == null) return;
        for (PdfExerciseAnnotationDto a : annotations) {
            if (a.type() == null || a.type().isBlank()) throw new BusinessException("annotation type must not be blank");
            if (!List.of("PENCIL", "BRUSH", "HIGHLIGHT", "TEXT_BOX").contains(a.type())) throw new BusinessException("invalid annotation type: " + a.type());
            if (a.color() == null || a.color().isBlank()) throw new BusinessException("annotation color must not be blank");
            if ("TEXT_BOX".equals(a.type())) {
                if (a.textContent() == null || a.textContent().isBlank()) throw new BusinessException("text annotation content must not be blank");
                if (a.fontSize() != null && (Double.isNaN(a.fontSize()) || a.fontSize() <= 0)) throw new BusinessException("text annotation font size must be positive");
                if (a.points() == null || a.points().isBlank()) throw new BusinessException("text annotation position must not be blank");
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
        return mapDocumentToDto(document, fields, List.of());
    }

    private PdfExerciseDocumentDto mapDocumentToDto(PdfExerciseDocumentEntity document,
                                                     List<PdfExerciseFieldDto> fields,
                                                     List<PdfExerciseAnnotationDto> annotations) {
        UUID questionId = document.getQuestion() != null ? document.getQuestion().getId() : null;
        Long mediaAssetId = document.getMediaAsset() != null
                ? document.getMediaAsset().getId()
                : null;
        return new PdfExerciseDocumentDto(
                document.getId(),
                document.getExercise().getId(),
                mediaAssetId,
                document.getIsDeleted(),
                document.getDeletionReason(),
                document.getDeletionExplanation(),
                document.getDeletedBy(),
                document.getDeletedAt(),
                document.getBinaryAvailable(),
                document.getPageCount(),
                document.getEffectiveSourcePageIndices(),
                fields,
                annotations,
                questionId,
                document.getEffectiveTitle(),
                document.getSourceType(),
                document.getImageWidth(),
                document.getImageHeight());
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

    private List<PdfExerciseAnnotationDto> mapAnnotationsToDto(List<PdfExerciseAnnotationEntity> entities) {
        return entities.stream().map(this::annotationEntityToDto).toList();
    }

    private PdfExerciseAnnotationDto annotationEntityToDto(PdfExerciseAnnotationEntity e) {
        return new PdfExerciseAnnotationDto(
                e.getId(),
                e.getPageIndex(),
                e.getSortOrder(),
                e.getType(),
                e.getColor(),
                e.getOpacity(),
                e.getWidth(),
                e.getPoints(),
                e.getRects(),
                e.getTextContent(),
                e.getFontSize());
    }
}