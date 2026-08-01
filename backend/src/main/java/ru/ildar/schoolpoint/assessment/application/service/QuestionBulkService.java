package ru.ildar.schoolpoint.assessment.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.application.dto.BulkOperationResponse;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionStatus;
import ru.ildar.schoolpoint.assessment.domain.TagEntity;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class QuestionBulkService {

    private final QuestionCommandService commandService;
    private final QuestionVersionService versionService;

    @Transactional
    public BulkOperationResponse bulkPublish(List<UUID> ids) {
        int success = 0;
        int failed = 0;
        for (UUID id : ids) {
            try {
                QuestionEntity question = commandService.findQuestion(id);
                UUID currentVersionId = question.getCurrentVersion()
                        .orElseThrow(() -> new IllegalStateException(
                                "Question " + id + " has no versions")).getId();
                versionService.publishVersion(id, currentVersionId);
                success++;
            } catch (Exception e) {
                failed++;
            }
        }
        return new BulkOperationResponse(ids.size(), success, failed);
    }

    @Transactional
    public BulkOperationResponse bulkArchive(List<UUID> ids) {
        int success = 0;
        int failed = 0;
        for (UUID id : ids) {
            try {
                QuestionEntity question = commandService.findQuestion(id);
                UUID currentVersionId = question.getCurrentVersion()
                        .orElseThrow(() -> new IllegalStateException(
                                "Question " + id + " has no versions")).getId();
                versionService.archiveVersion(id, currentVersionId);
                success++;
            } catch (Exception e) {
                failed++;
            }
        }
        return new BulkOperationResponse(ids.size(), success, failed);
    }

    @Transactional
    public BulkOperationResponse bulkDelete(List<UUID> ids) {
        int success = 0;
        int failed = 0;
        for (UUID id : ids) {
            try {
                commandService.deleteQuestion(id);
                success++;
            } catch (Exception e) {
                failed++;
            }
        }
        return new BulkOperationResponse(ids.size(), success, failed);
    }

    @Transactional
    public void bulkAddTags(List<UUID> questionIds, List<UUID> tagIds) {
        Set<TagEntity> tagsToAdd = commandService.resolveTags(tagIds);
        for (UUID id : questionIds) {
            QuestionEntity question = commandService.findQuestion(id);
            question.getCurrentVersion().ifPresent(v -> {
                if (v.getStatus() == QuestionStatus.DRAFT) {
                    Set<TagEntity> merged = new HashSet<>(v.getTags());
                    merged.addAll(tagsToAdd);
                    v.replaceTags(merged);
                }
            });
        }
    }
}
