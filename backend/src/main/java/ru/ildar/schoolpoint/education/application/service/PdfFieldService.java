package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import ru.ildar.schoolpoint.authorization.exception.AccessDeniedException;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseAnnotationDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseDocumentDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfExerciseFieldDto;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfPageGeometryDto;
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
import ru.ildar.schoolpoint.education.domain.document.PdfFieldGeometryValidator;
import ru.ildar.schoolpoint.education.domain.document.PdfPageGeometryValidator;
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
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Application service for managing PDF exercise fields and page structure.
 * <p>
 * Provides a <b>diff-based upsert</b> strategy: within a single transaction the existing
 * fields/annotations of a document are loaded and indexed by {@code id}; records whose
 * {@code id} is absent from the incoming list are deleted; incoming DTOs with a matching
 * {@code id} update the existing record <b>in place</b> (the server-generated UUID is
 * preserved); incoming DTOs with {@code id == null} create new records (new UUID
 * generated); incoming DTOs with an {@code id} that does not belong to this document
 * (foreign, cross-document, or previously deleted) are rejected with
 * {@code BUSINESS_CONFLICT} (HTTP 409). Object-level authorization mirrors the
 * exercise-edit checks in {@link ExerciseCommandService}: school-context scoping,
 * DRAFT-owner enforcement, and system-exercise permission gating.
 */
@Service
@RequiredArgsConstructor
public class PdfFieldService {

    private static final Logger log = LoggerFactory.getLogger(PdfFieldService.class);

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

    /**
     * Bulk-replaces all fields of a PDF exercise document within a single transaction using
     * a <b>diff-based upsert</b> strategy:
     * <ol>
     *   <li>Existing records of the document are loaded and indexed by {@code id}.</li>
     *   <li>Records whose {@code id} is absent from the incoming list are deleted.</li>
     *   <li>Incoming DTOs with a matching {@code id} update the existing record <b>in place</b>
     *       (the server-generated UUID is preserved).</li>
     *   <li>Incoming DTOs with {@code id == null} create new records (new UUID generated).</li>
     *   <li>Incoming DTOs with an {@code id} that does not belong to this document
     *       (foreign / cross-document, or a previously deleted {@code id} of this same
   *       document) are rejected with {@code BUSINESS_CONFLICT} (HTTP 409) — ID-hijacking
   *       protection for this document.</li>
     * </ol>
     * This preserves field identity across replacements so client-stored field references
     * remain valid and {@code answer_json} (keyed by fieldId) keeps resolving correctly.
     *
     * @param exerciseId     owning exercise
     * @param documentId     target PDF document
     * @param fields         new field list (empty clears all fields)
     * @param currentUserId  user performing the change (must be able to edit the exercise)
     * @return saved fields with their identifiers (existing IDs preserved, new IDs generated)
     */
    @Transactional
    public List<PdfExerciseFieldDto> bulkReplaceFields(Long exerciseId, UUID documentId,
                                                       List<PdfExerciseFieldDto> fields,
                                                       Long currentUserId,
                                                       Long expectedVersion) {
        requireExerciseEditable(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        // E1.5 optimistic locking: reject stale versions before mutating anything.
        Long currentVersion = document.getVersion();
        if (expectedVersion != null && !expectedVersion.equals(currentVersion)) {
            throw new BusinessException(
                    "Document " + documentId + " version mismatch: expected " + expectedVersion
                            + ", current " + currentVersion,
                    "BUSINESS_CONFLICT");
        }
        // Atomically force-increment the parent document version. bulk-replace mutates only
        // child tables (fields), so the document row itself is not dirty and JPA @Version would
        // not bump on flush. The conditional UPDATE below is race-free: parallel transactions
        // that both read version V will see only ONE succeed (updatedRows == 1); the other gets
        // 0 rows and is rejected below with BUSINESS_CONFLICT.
        int updatedRows = pdfDocumentPort.incrementDocumentVersionIfMatches(document.getId(), currentVersion);
        if (updatedRows != 1) {
            throw new BusinessException(
                    "Document " + documentId + " was modified by another user. Current version "
                            + "no longer matches " + currentVersion,
                    "BUSINESS_CONFLICT");
        }
        // Normalize null incoming list BEFORE validation so a null payload is
        // treated as an empty replace (clears all fields).
        if (fields == null) {
            fields = List.of();
        }
        validateFields(fields, document);

        // 1. Load existing records indexed by id
        List<PdfExerciseFieldEntity> existing = pdfFieldPort.findByPdfDocumentId(document.getId());
        Map<UUID, PdfExerciseFieldEntity> existingById = new HashMap<>();
        for (PdfExerciseFieldEntity e : existing) {
            existingById.put(e.getId(), e);
        }

        // 2. Determine which existing records to delete (ids not in the incoming list)
        Set<UUID> incomingIds = new HashSet<>();
        List<PdfExerciseFieldEntity> toSave = new ArrayList<>(fields.size());
        List<String> clientKeys = new ArrayList<>(fields.size());
        int created = 0, updated = 0;

        for (PdfExerciseFieldDto dto : fields) {
            UUID dtoId = dto.id();
            if (dtoId == null) {
                // New record — create entity (id will be generated by JPA)
                PdfExerciseFieldEntity entity = new PdfExerciseFieldEntity(
                        document,
                        dto.pageIndex(), dto.sortOrder(),
                        dto.x(), dto.y(), dto.width(), dto.height(),
                        dto.fieldType(), dto.name(), dto.required(), dto.readOnly(), dto.value(),
                        dto.fontSize(), dto.textColor(),
                        dto.correctAnswers(), dto.caseSensitive(), dto.exactMatch());
                toSave.add(entity);
                created++;
            } else if (existingById.containsKey(dtoId)) {
                // Existing record of this document — update in place, preserve id
                PdfExerciseFieldEntity entity = existingById.get(dtoId);
                entity.applyFrom(
                        dto.pageIndex(), dto.sortOrder(),
                        dto.x(), dto.y(), dto.width(), dto.height(),
                        dto.fieldType(), dto.name(), dto.required(), dto.readOnly(),
                        dto.value(), dto.fontSize(), dto.textColor(),
                        dto.correctAnswers(), dto.caseSensitive(), dto.exactMatch());
                toSave.add(entity);
                updated++;
            } else {
                // Foreign or stale id — reject with conflict
                throw new BusinessException(
                        "Field id " + dtoId + " does not belong to document " + documentId,
                        "BUSINESS_CONFLICT");
            }
            // Transport-only correlation key echoed back for reconciliation; never persisted.
            clientKeys.add(dto.clientKey());
            incomingIds.add(dtoId);
        }

        // 3. Delete existing records whose id is not in the incoming list
        List<UUID> toDelete = existingById.keySet().stream()
                .filter(id -> !incomingIds.contains(id))
                .toList();
        int deleted = 0;
        if (!toDelete.isEmpty()) {
            pdfFieldPort.deleteByIds(toDelete);
            deleted = toDelete.size();
        }

        // 4. Save new + updated records
        List<PdfExerciseFieldEntity> saved = pdfFieldPort.saveAll(toSave);

        log.debug("bulkReplaceFields: documentId={} created={} updated={} deleted={}",
                documentId, created, updated, deleted);

        return mapFieldsToDto(saved, clientKeys);
    }

    /**
     * Bulk-replaces all annotations of a PDF exercise document within a single transaction using
     * a <b>diff-based upsert</b> strategy (see {@link #bulkReplaceFields} for details).
     * <p>
     * Existing annotation {@code id} values are preserved when the incoming DTO carries a matching
     * {@code id}; new annotations (id == null) get a server-generated UUID; foreign / cross-document
     * ids, or a previously deleted {@code id} of this same document, are rejected with
     * {@code BUSINESS_CONFLICT} (HTTP 409) — ID-hijacking protection for this document.
     *
     * @param exerciseId     owning exercise
     * @param documentId     target PDF document
     * @param annotations    new annotation list (empty clears all annotations)
     * @param currentUserId  user performing the change (must be able to edit the exercise)
     * @return saved annotations with their identifiers
     */
    @Transactional
    public List<PdfExerciseAnnotationDto> bulkReplaceAnnotations(Long exerciseId, UUID documentId,
                                                                List<PdfExerciseAnnotationDto> annotations,
                                                                Long currentUserId,
                                                                Long expectedVersion) {
        requireExerciseEditable(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        // E1.5 optimistic locking: reject stale versions before mutating anything.
        Long currentVersion = document.getVersion();
        if (expectedVersion != null && !expectedVersion.equals(currentVersion)) {
            throw new BusinessException(
                    "Document " + documentId + " version mismatch: expected " + expectedVersion
                            + ", current " + currentVersion,
                    "BUSINESS_CONFLICT");
        }
        // Atomically force-increment the parent document version. bulk-replace mutates only
        // child tables (annotations), so the document row itself is not dirty and JPA @Version
        // would not bump on flush. The conditional UPDATE below is race-free.
        int updatedRows = pdfDocumentPort.incrementDocumentVersionIfMatches(document.getId(), currentVersion);
        if (updatedRows != 1) {
            throw new BusinessException(
                    "Document " + documentId + " was modified by another user. Current version "
                            + "no longer matches " + currentVersion,
                    "BUSINESS_CONFLICT");
        }
        // Normalize null incoming list BEFORE validation so a null payload is treated
        // as an empty replace (clears all annotations) and never triggers an NPE.
        if (annotations == null) {
            annotations = List.of();
        }
        validateAnnotations(annotations, document);

        // 1. Load existing records indexed by id
        List<PdfExerciseAnnotationEntity> existing = pdfAnnotationPort.findByPdfDocumentId(document.getId());
        Map<UUID, PdfExerciseAnnotationEntity> existingById = new HashMap<>();
        for (PdfExerciseAnnotationEntity e : existing) {
            existingById.put(e.getId(), e);
        }

        // 2. Process incoming DTOs
        Set<UUID> incomingIds = new HashSet<>();
        List<PdfExerciseAnnotationEntity> toSave = new ArrayList<>(annotations.size());
        List<String> clientKeys = new ArrayList<>(annotations.size());
        int created = 0, updated = 0;

        for (PdfExerciseAnnotationDto dto : annotations) {
            UUID dtoId = dto.id();
            if (dtoId == null) {
                PdfExerciseAnnotationEntity entity = new PdfExerciseAnnotationEntity(
                        document,
                        dto.pageIndex(), dto.sortOrder(),
                        dto.type(), dto.color(), dto.opacity(), dto.width(),
                        dto.points(), dto.rects(), dto.textContent(), dto.fontSize());
                toSave.add(entity);
                created++;
            } else if (existingById.containsKey(dtoId)) {
                PdfExerciseAnnotationEntity entity = existingById.get(dtoId);
                entity.applyFrom(
                        dto.pageIndex(), dto.sortOrder(),
                        dto.type(), dto.color(), dto.opacity(), dto.width(),
                        dto.points(), dto.rects(), dto.textContent(), dto.fontSize());
                toSave.add(entity);
                updated++;
            } else {
                throw new BusinessException(
                        "Annotation id " + dtoId + " does not belong to document " + documentId,
                        "BUSINESS_CONFLICT");
            }
            clientKeys.add(dto.clientKey());
            incomingIds.add(dtoId);
        }

        // 3. Delete existing records whose id is not in the incoming list
        List<UUID> toDelete = existingById.keySet().stream()
                .filter(id -> !incomingIds.contains(id))
                .toList();
        int deleted = 0;
        if (!toDelete.isEmpty()) {
            pdfAnnotationPort.deleteByIds(toDelete);
            deleted = toDelete.size();
        }

        // 4. Save new + updated records
        List<PdfExerciseAnnotationEntity> saved = pdfAnnotationPort.saveAll(toSave);

        log.debug("bulkReplaceAnnotations: documentId={} created={} updated={} deleted={}",
                documentId, created, updated, deleted);

        return mapAnnotationsToDto(saved, clientKeys);
    }

    @Transactional
    public PdfExerciseDocumentDto createDocument(Long exerciseId, Long mediaAssetId, int pageCount,
                                                  List<Integer> sourcePageIndices, Long currentUserId) {
        return createDocument(exerciseId, mediaAssetId, pageCount, sourcePageIndices, null, currentUserId, null);
    }

    @Transactional
    public PdfExerciseDocumentDto createDocument(Long exerciseId, Long mediaAssetId, int pageCount,
                                                  List<Integer> sourcePageIndices, UUID questionId, Long currentUserId) {
        return createDocument(exerciseId, mediaAssetId, pageCount, sourcePageIndices, questionId, currentUserId, null);
    }

    @Transactional
    public PdfExerciseDocumentDto createDocument(Long exerciseId, Long mediaAssetId, int pageCount,
                                                  List<Integer> sourcePageIndices, UUID questionId, Long currentUserId,
                                                  String pageGeometryJson) {
        requireExerciseEditable(exerciseId, currentUserId);
        Exercise exercise = exercisePersistencePort.findByIdAndSchoolId(exerciseId, resolveSchoolId())
                .orElseThrow(() -> new NotFoundException("Exercise not found: " + exerciseId));

        MediaAsset mediaAsset = mediaAssetRepository.findByIdWithLock(mediaAssetId)
                .orElseThrow(() -> new NotFoundException("Media asset not found: " + mediaAssetId));
        if (mediaAsset.isDeleted()) {
            throw new NotFoundException("Media asset not found: " + mediaAssetId);
        }
        requireCompatibleAsset(mediaAsset, BlockType.PDF);

        List<PdfPageGeometryDto> pageGeometry = PdfPageGeometryValidator.parseAndValidate(
                pageGeometryJson, pageCount, false);

        PdfExerciseDocumentEntity document = new PdfExerciseDocumentEntity(
                exercise, mediaAsset, pageCount, currentUserId);

        if (sourcePageIndices != null && !sourcePageIndices.isEmpty()) {
            document.setSourcePageIndices(sourcePageIndices);
        }
        if (pageGeometry != null) {
            document.updatePageGeometry(PdfPageGeometryValidator.toJson(pageGeometry));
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

        validateSourcePageIndices(sourcePageIndices, document.getPageCount());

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
        return updateDocumentFile(exerciseId, documentId, mediaAssetId, pageCount, sourcePageIndices,
                currentUserId, null);
    }

    @Transactional
    public PdfExerciseDocumentDto updateDocumentFile(Long exerciseId, UUID documentId,
                                                     Long mediaAssetId, int pageCount,
                                                     List<Integer> sourcePageIndices, Long currentUserId,
                                                     String pageGeometryJson) {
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
        if (sourcePageIndices != null) {
            validateSourcePageIndices(sourcePageIndices, pageCount);
        }
        List<PdfPageGeometryDto> pageGeometry = PdfPageGeometryValidator.parseAndValidate(
                pageGeometryJson, pageCount, false);

        document.updateFile(newAsset, pageCount, currentUserId);
        if (sourcePageIndices != null) {
            document.setSourcePageIndices(sourcePageIndices);
        }
        // A new file never keeps old page geometry: apply new geometry or reset to legacy null.
        document.updatePageGeometry(pageGeometry == null ? null : PdfPageGeometryValidator.toJson(pageGeometry));
        PdfExerciseDocumentEntity saved = pdfDocumentPort.save(document);

        deleteFieldsAndAnnotationsOutsidePageCount(saved.getId(), pageCount);

        List<PdfExerciseFieldDto> fields = mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(saved.getId()));
        List<PdfExerciseAnnotationDto> annotations = mapAnnotationsToDto(pdfAnnotationPort.findByPdfDocumentId(saved.getId()));
        return mapDocumentToDto(saved, fields, annotations);
    }

    @Transactional
    public PdfExerciseDocumentDto updatePageGeometry(Long exerciseId, UUID documentId,
                                                      List<PdfPageGeometryDto> geometry, Long currentUserId) {
        requireExerciseEditable(exerciseId, currentUserId);
        PdfExerciseDocumentEntity document = requireDocumentInExercise(exerciseId, documentId);
        if (document.isImage()) {
            throw new BusinessException("IMAGE documents do not have PDF page geometry");
        }
        if (geometry == null) {
            throw new BusinessException("pageGeometry must not be null");
        }
        PdfPageGeometryValidator.validate(geometry, document.getPageCount(), false);
        document.updatePageGeometry(PdfPageGeometryValidator.toJson(geometry));
        PdfExerciseDocumentEntity saved = pdfDocumentPort.save(document);
        List<PdfExerciseFieldDto> fields = mapFieldsToDto(pdfFieldPort.findByPdfDocumentId(saved.getId()));
        List<PdfExerciseAnnotationDto> annotations = mapAnnotationsToDto(pdfAnnotationPort.findByPdfDocumentId(saved.getId()));
        return mapDocumentToDto(saved, fields, annotations);
    }

    private void validateSourcePageIndices(List<Integer> sourcePageIndices, int pageCount) {
        if (sourcePageIndices == null) {
            return;
        }
        Set<Integer> seen = new HashSet<>();
        for (Integer idx : sourcePageIndices) {
            if (idx == null) {
                throw new BusinessException("sourcePageIndices must not contain null");
            }
            if (idx < 0 || idx >= pageCount) {
                throw new BusinessException("sourcePageIndices index " + idx
                        + " must be in [0, " + (pageCount - 1) + "]");
            }
            if (!seen.add(idx)) {
                throw new BusinessException("sourcePageIndices contains duplicate index " + idx);
            }
        }
    }

    private void deleteFieldsAndAnnotationsOutsidePageCount(UUID documentId, int pageCount) {
        List<Integer> staleFieldPages = new ArrayList<>();
        List<PdfExerciseFieldEntity> existingFields = pdfFieldPort.findByPdfDocumentId(documentId);
        if (existingFields != null) {
            for (PdfExerciseFieldEntity f : existingFields) {
                if (f.getPageIndex() == null || f.getPageIndex() < 0 || f.getPageIndex() >= pageCount) {
                    staleFieldPages.add(f.getPageIndex() == null ? -1 : f.getPageIndex());
                }
            }
        }
        List<Integer> distinctStaleFields = staleFieldPages.stream().distinct().toList();
        if (!distinctStaleFields.isEmpty()) {
            pdfFieldPort.deleteByPdfDocumentIdAndPageIndexIn(documentId, distinctStaleFields);
        }

        List<Integer> staleAnnotationPages = new ArrayList<>();
        List<PdfExerciseAnnotationEntity> existingAnnotations = pdfAnnotationPort.findByPdfDocumentId(documentId);
        if (existingAnnotations != null) {
            for (PdfExerciseAnnotationEntity a : existingAnnotations) {
                if (a.getPageIndex() == null || a.getPageIndex() < 0 || a.getPageIndex() >= pageCount) {
                    staleAnnotationPages.add(a.getPageIndex() == null ? -1 : a.getPageIndex());
                }
            }
        }
        List<Integer> distinctStaleAnnotations = staleAnnotationPages.stream().distinct().toList();
        if (!distinctStaleAnnotations.isEmpty()) {
            pdfAnnotationPort.deleteByPdfDocumentIdAndPageIndexIn(documentId, distinctStaleAnnotations);
        }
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

    private void validateFields(List<PdfExerciseFieldDto> fields, PdfExerciseDocumentEntity document) {
        Set<Integer> allowedSourcePages = Set.copyOf(document.getEffectiveSourcePageIndices());
        PdfFieldGeometryValidator.PageBoundsResolver resolver = pageBoundsResolver(document);
        PdfFieldGeometryValidator.validateFields(fields, allowedSourcePages, document.isImage(), resolver);
    }

    private void validateAnnotations(List<PdfExerciseAnnotationDto> annotations, PdfExerciseDocumentEntity document) {
        Set<Integer> allowedSourcePages = Set.copyOf(document.getEffectiveSourcePageIndices());
        PdfFieldGeometryValidator.PageBoundsResolver resolver = pageBoundsResolver(document);
        PdfFieldGeometryValidator.validateAnnotations(annotations, allowedSourcePages, document.isImage(), resolver);
    }

    /**
     * Resolves validation bounds per source page: IMAGE uses image dimensions;
     * PDF uses stored pageGeometry (CropBox in unrotated user-space); legacy PDF
     * without geometry falls back to A4 595x842 pt.
     */
    private PdfFieldGeometryValidator.PageBoundsResolver pageBoundsResolver(PdfExerciseDocumentEntity document) {
        if (document.isImage()) {
            double w = document.getImageWidth() != null && document.getImageWidth() > 0
                    ? document.getImageWidth()
                    : PdfFieldGeometryValidator.DEFAULT_PAGE_WIDTH_PT;
            double h = document.getImageHeight() != null && document.getImageHeight() > 0
                    ? document.getImageHeight()
                    : PdfFieldGeometryValidator.DEFAULT_PAGE_HEIGHT_PT;
            return pageIndex -> new PdfFieldGeometryValidator.PageBounds(0, 0, w, h);
        }
        List<PdfPageGeometryDto> geometry = PdfPageGeometryValidator.fromJsonOrNull(document.getPageGeometry());
        Map<Integer, PdfPageGeometryDto> byPage = new HashMap<>();
        if (geometry != null) {
            for (PdfPageGeometryDto g : geometry) {
                byPage.put(g.pageIndex(), g);
            }
        }
        return pageIndex -> {
            PdfPageGeometryDto g = byPage.get(pageIndex);
            if (g != null) {
                return new PdfFieldGeometryValidator.PageBounds(
                        g.cropBoxX(),
                        g.cropBoxY(),
                        g.cropBoxX() + g.cropBoxWidth(),
                        g.cropBoxY() + g.cropBoxHeight());
            }
            return new PdfFieldGeometryValidator.PageBounds(
                    0,
                    0,
                    PdfFieldGeometryValidator.DEFAULT_PAGE_WIDTH_PT,
                    PdfFieldGeometryValidator.DEFAULT_PAGE_HEIGHT_PT);
        };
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
        List<PdfPageGeometryDto> pageGeometry = document.isImage()
                ? null
                : PdfPageGeometryValidator.fromJsonOrNull(document.getPageGeometry());
        return new PdfExerciseDocumentDto(
                document.getId(),
                document.getVersion(),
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
                document.getImageHeight(),
                pageGeometry);
    }

    private List<PdfExerciseFieldDto> mapFieldsToDto(List<PdfExerciseFieldEntity> entities) {
        return mapFieldsToDto(entities, null);
    }

    private List<PdfExerciseFieldDto> mapFieldsToDto(List<PdfExerciseFieldEntity> entities, List<String> clientKeys) {
        if (clientKeys == null) {
            return entities.stream().map(this::fieldEntityToDto).toList();
        }
        List<PdfExerciseFieldDto> result = new ArrayList<>(entities.size());
        for (int i = 0; i < entities.size(); i++) {
            String clientKey = i < clientKeys.size() ? clientKeys.get(i) : null;
            result.add(fieldEntityToDto(entities.get(i), clientKey));
        }
        return result;
    }

    private PdfExerciseFieldDto fieldEntityToDto(PdfExerciseFieldEntity e) {
        return fieldEntityToDto(e, null);
    }

    private PdfExerciseFieldDto fieldEntityToDto(PdfExerciseFieldEntity e, String clientKey) {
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
                e.getExactMatch(),
                clientKey);
    }

    private List<PdfExerciseAnnotationDto> mapAnnotationsToDto(List<PdfExerciseAnnotationEntity> entities) {
        return mapAnnotationsToDto(entities, null);
    }

    private List<PdfExerciseAnnotationDto> mapAnnotationsToDto(List<PdfExerciseAnnotationEntity> entities,
                                                                List<String> clientKeys) {
        if (clientKeys == null) {
            return entities.stream().map(this::annotationEntityToDto).toList();
        }
        List<PdfExerciseAnnotationDto> result = new ArrayList<>(entities.size());
        for (int i = 0; i < entities.size(); i++) {
            String clientKey = i < clientKeys.size() ? clientKeys.get(i) : null;
            result.add(annotationEntityToDto(entities.get(i), clientKey));
        }
        return result;
    }

    private PdfExerciseAnnotationDto annotationEntityToDto(PdfExerciseAnnotationEntity e) {
        return annotationEntityToDto(e, null);
    }

    private PdfExerciseAnnotationDto annotationEntityToDto(PdfExerciseAnnotationEntity e, String clientKey) {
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
                e.getFontSize(),
                clientKey);
    }
}