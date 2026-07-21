package ru.ildar.schoolpoint.cmf.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.cmf.application.dto.DraftResponse;
import ru.ildar.schoolpoint.cmf.application.mapper.DraftMapper;
import ru.ildar.schoolpoint.cmf.domain.model.Draft;
import ru.ildar.schoolpoint.cmf.infrastructure.repository.DraftRepository;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional
public class WorkflowService {

    private final DraftRepository draftRepository;
    private final DraftMapper draftMapper;
    private final Audit audit;

    public DraftResponse submit(Long draftId, Long userId) {
        Draft draft = draftRepository.findByIdAndIsDeletedFalse(draftId)
                .orElseThrow(() -> new NotFoundException("Draft not found: " + draftId));

        draft.submit(userId);

        Draft saved = draftRepository.save(draft);
        log.info("Submitted Draft: id={}, status={}", saved.getId(), saved.getWorkflowStatus());

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_WORKFLOW", draftId.toString(),
                    saved.getContentType().name(),
                    ContentDetails.of("CMF_WORKFLOW", draftId.toString(), saved.getContentType().name(), "SUBMITTED"))
            .by(userId, null, null, null)
            .commit();
        return draftMapper.toResponse(saved);
    }

    public DraftResponse assignReviewer(Long draftId, Long userId) {
        Draft draft = draftRepository.findByIdAndIsDeletedFalse(draftId)
                .orElseThrow(() -> new NotFoundException("Draft not found: " + draftId));

        draft.assignReviewer(userId);

        Draft saved = draftRepository.save(draft);
        log.info("Assigned reviewer for Draft: id={}, status={}", saved.getId(), saved.getWorkflowStatus());

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_WORKFLOW", draftId.toString(),
                    saved.getContentType().name(),
                    ContentDetails.of("CMF_WORKFLOW", draftId.toString(), saved.getContentType().name(), "REVIEWER_ASSIGNED"))
            .by(userId, null, null, null)
            .commit();
        return draftMapper.toResponse(saved);
    }

    public DraftResponse approve(Long draftId, Long userId) {
        Draft draft = draftRepository.findByIdAndIsDeletedFalse(draftId)
                .orElseThrow(() -> new NotFoundException("Draft not found: " + draftId));

        draft.approve(userId);

        Draft saved = draftRepository.save(draft);
        log.info("Approved Draft: id={}, status={}", saved.getId(), saved.getWorkflowStatus());

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_WORKFLOW", draftId.toString(),
                    saved.getContentType().name(),
                    ContentDetails.of("CMF_WORKFLOW", draftId.toString(), saved.getContentType().name(), "APPROVED"))
            .by(userId, null, null, null)
            .commit();
        return draftMapper.toResponse(saved);
    }

    public DraftResponse requestChanges(Long draftId, Long userId, String comment) {
        Draft draft = draftRepository.findByIdAndIsDeletedFalse(draftId)
                .orElseThrow(() -> new NotFoundException("Draft not found: " + draftId));

        draft.requestChanges(userId, comment);

        Draft saved = draftRepository.save(draft);
        log.info("Requested changes for Draft: id={}, status={}", saved.getId(), saved.getWorkflowStatus());

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_WORKFLOW", draftId.toString(),
                    saved.getContentType().name(),
                    ContentDetails.of("CMF_WORKFLOW", draftId.toString(), saved.getContentType().name(), "CHANGES_REQUESTED"))
            .by(userId, null, null, null)
            .commit();
        return draftMapper.toResponse(saved);
    }

    public DraftResponse reject(Long draftId, Long userId, String comment) {
        Draft draft = draftRepository.findByIdAndIsDeletedFalse(draftId)
                .orElseThrow(() -> new NotFoundException("Draft not found: " + draftId));

        draft.reject(userId, comment);

        Draft saved = draftRepository.save(draft);
        log.info("Rejected Draft: id={}, status={}", saved.getId(), saved.getWorkflowStatus());

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_WORKFLOW", draftId.toString(),
                    saved.getContentType().name(),
                    ContentDetails.of("CMF_WORKFLOW", draftId.toString(), saved.getContentType().name(), "REJECTED"))
            .by(userId, null, null, null)
            .commit();
        return draftMapper.toResponse(saved);
    }

    public DraftResponse archive(Long draftId, Long userId) {
        Draft draft = draftRepository.findByIdAndIsDeletedFalse(draftId)
                .orElseThrow(() -> new NotFoundException("Draft not found: " + draftId));

        draft.archive(userId);

        Draft saved = draftRepository.save(draft);
        log.info("Archived Draft: id={}, status={}", saved.getId(), saved.getWorkflowStatus());

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_WORKFLOW", draftId.toString(),
                    saved.getContentType().name(),
                    ContentDetails.of("CMF_WORKFLOW", draftId.toString(), saved.getContentType().name(), "ARCHIVED"))
            .by(userId, null, null, null)
            .commit();
        return draftMapper.toResponse(saved);
    }

    public DraftResponse restore(Long draftId, Long userId) {
        Draft draft = draftRepository.findByIdAndIsDeletedFalse(draftId)
                .orElseThrow(() -> new NotFoundException("Draft not found: " + draftId));

        draft.restore(userId);

        Draft saved = draftRepository.save(draft);
        log.info("Restored Draft: id={}, status={}", saved.getId(), saved.getWorkflowStatus());

        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_WORKFLOW", draftId.toString(),
                    saved.getContentType().name(),
                    ContentDetails.of("CMF_WORKFLOW", draftId.toString(), saved.getContentType().name(), "RESTORED"))
            .by(userId, null, null, null)
            .commit();
        return draftMapper.toResponse(saved);
    }
}
