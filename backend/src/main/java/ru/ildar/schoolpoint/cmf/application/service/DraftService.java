package ru.ildar.schoolpoint.cmf.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.cmf.application.dto.*;
import ru.ildar.schoolpoint.cmf.application.mapper.DraftMapper;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.cmf.domain.enums.WorkflowStatus;
import ru.ildar.schoolpoint.cmf.domain.model.Draft;
import ru.ildar.schoolpoint.cmf.infrastructure.repository.DraftRepository;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class DraftService {

    private final DraftRepository draftRepository;
    private final DraftMapper draftMapper;
    private final Audit audit;

    public Page<DraftResponse> search(ContentType contentType, WorkflowStatus workflowStatus, 
                                     Long authorId, Pageable pageable) {
        return draftRepository.search(contentType, workflowStatus, authorId, pageable)
                .map(draftMapper::toResponse);
    }

    public DraftResponse findById(Long id) {
        return draftRepository.findByIdAndIsDeletedFalse(id)
                .map(draftMapper::toResponse)
                .orElseThrow(() -> new NotFoundException("Draft not found: " + id));
    }

    public DraftResponse findByContentReference(ContentType contentType, Long contentId) {
        return draftRepository.findByContentReference_ContentTypeAndContentReference_ContentIdAndIsDeletedFalse(
                contentType, contentId)
                .map(draftMapper::toResponse)
                .orElseThrow(() -> new NotFoundException(
                    "Draft not found for " + contentType + ":" + contentId));
    }

    @Transactional
    public DraftResponse createDraft(DraftCreateRequest request, Long userId) {
        if (draftRepository.existsByContentReference_ContentTypeAndContentReference_ContentIdAndIsDeletedFalse(
                request.getContentType(), request.getContentId())) {
            throw new BusinessException("Draft already exists for " + 
                request.getContentType() + ":" + request.getContentId());
        }

        Draft draft = new Draft(
            request.getContentType(),
            request.getContentId(),
            userId,
            request.getContentData(),
            request.getVisibilityScope() != null ? request.getVisibilityScope() : VisibilityScope.PRIVATE
        );

        Draft saved = draftRepository.save(draft);
        log.info("Created Draft: id={}, contentType={}, contentId={}", 
            saved.getId(), saved.getContentType(), saved.getContentId());

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_DRAFT", saved.getId().toString(), 
                    saved.getContentType().name(),
                    ContentDetails.created("CMF_DRAFT", saved.getId().toString(), saved.getContentType().name()))
            .by(userId, null, null, null)
            .commit();
        return draftMapper.toResponse(saved);
    }

    @Transactional
    public DraftResponse updateDraft(Long id, DraftUpdateRequest request, Long userId) {
        Draft draft = draftRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Draft not found: " + id));

        draft.updateContent(request.getContentData(), userId);

        Draft saved = draftRepository.save(draft);
        log.info("Updated Draft: id={}", saved.getId());

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_DRAFT", id.toString(), 
                    saved.getContentType().name(),
                    ContentDetails.updated("CMF_DRAFT", id.toString(), saved.getContentType().name()))
            .by(userId, null, null, null)
            .commit();
        return draftMapper.toResponse(saved);
    }

    @Transactional
    public void deleteDraft(Long id, Long userId) {
        Draft draft = draftRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Draft not found: " + id));

        draft.markDeleted(userId);
        draftRepository.save(draft);
        log.info("Deleted Draft: id={}", id);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_DRAFT", id.toString(),
                    draft.getContentType().name(),
                    ContentDetails.deleted("CMF_DRAFT", id.toString(), draft.getContentType().name()))
            .by(userId, null, null, null)
            .commit();
    }

    @Transactional
    public DraftResponse changeVisibility(Long id, VisibilityScope newScope, Long userId) {
        Draft draft = draftRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Draft not found: " + id));

        draft.changeVisibility(newScope, userId);

        Draft saved = draftRepository.save(draft);
        log.info("Changed visibility for Draft: id={}, scope={}", saved.getId(), newScope);

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_DRAFT", id.toString(),
                    saved.getContentType().name(),
                    ContentDetails.of("CMF_DRAFT", id.toString(), saved.getContentType().name(), "VISIBILITY_CHANGED"))
            .by(userId, null, null, null)
            .commit();
        return draftMapper.toResponse(saved);
    }
}
