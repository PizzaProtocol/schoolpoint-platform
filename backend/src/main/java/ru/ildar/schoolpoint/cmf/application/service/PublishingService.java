package ru.ildar.schoolpoint.cmf.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.cmf.application.dto.DraftResponse;
import ru.ildar.schoolpoint.cmf.application.dto.SnapshotResponse;
import ru.ildar.schoolpoint.cmf.application.mapper.DraftMapper;
import ru.ildar.schoolpoint.cmf.application.mapper.SnapshotMapper;
import ru.ildar.schoolpoint.cmf.domain.model.ContentSnapshot;
import ru.ildar.schoolpoint.cmf.domain.model.Draft;
import ru.ildar.schoolpoint.cmf.infrastructure.repository.ContentSnapshotRepository;
import ru.ildar.schoolpoint.cmf.infrastructure.repository.DraftRepository;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;

import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional
public class PublishingService {

    private final DraftRepository draftRepository;
    private final ContentSnapshotRepository snapshotRepository;
    private final DraftMapper draftMapper;
    private final SnapshotMapper snapshotMapper;
    private final Audit audit;

    public DraftResponse publish(Long draftId, Long publisherId) {
        Draft draft = draftRepository.findByIdAndIsDeletedFalse(draftId)
                .orElseThrow(() -> new NotFoundException("Draft not found: " + draftId));

        draft.publish(publisherId);

        ContentSnapshot snapshot = createSnapshot(draft, publisherId);
        log.info("Published Draft: id={}, snapshotId={}", draft.getId(), snapshot.getSnapshotId());

        Draft saved = draftRepository.save(draft);
        audit.record()
            .custom(AuditEventType.SYSTEM_SETTING_UPDATED, "CMF_PUBLISH", draft.getId().toString(),
                    draft.getContentType().name(),
                    ContentDetails.of("CMF_PUBLISH", draft.getId().toString(), draft.getContentType().name(), "PUBLISHED"))
            .by(publisherId, null, null, null)
            .commit();
        return draftMapper.toResponse(saved);
    }

    private ContentSnapshot createSnapshot(Draft draft, Long publisherId) {
        Optional<Integer> maxVersion = snapshotRepository.findMaxVersionNumber(
            draft.getContentType(), draft.getContentId()
        );

        int nextVersion = maxVersion.map(v -> v + 1).orElse(1);

        ContentSnapshot snapshot = new ContentSnapshot(
            draft.getContentType(),
            draft.getContentId(),
            nextVersion,
            draft.getContentData(),
            publisherId
        );

        return snapshotRepository.save(snapshot);
    }

    @Transactional(readOnly = true)
    public List<SnapshotResponse> getHistory(ru.ildar.schoolpoint.cmf.domain.enums.ContentType contentType, Long contentId) {
        return snapshotRepository.findByContentTypeAndContentIdOrderByVersionNumberDesc(contentType, contentId)
                .stream()
                .map(snapshotMapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public SnapshotResponse getSnapshot(java.util.UUID snapshotId) {
        return snapshotRepository.findBySnapshotId(snapshotId)
                .map(snapshotMapper::toResponse)
                .orElseThrow(() -> new NotFoundException("Snapshot not found: " + snapshotId));
    }

    @Transactional(readOnly = true)
    public SnapshotResponse getSnapshotByVersion(ru.ildar.schoolpoint.cmf.domain.enums.ContentType contentType, 
                                                 Long contentId, Integer versionNumber) {
        return snapshotRepository.findByContentTypeAndContentIdAndVersionNumber(contentType, contentId, versionNumber)
                .map(snapshotMapper::toResponse)
                .orElseThrow(() -> new NotFoundException(
                    "Snapshot not found for " + contentType + ":" + contentId + " v" + versionNumber));
    }
}
