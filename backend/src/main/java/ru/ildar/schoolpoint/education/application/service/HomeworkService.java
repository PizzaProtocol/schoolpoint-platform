package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.dto.HomeworkItemCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.HomeworkItemResponse;
import ru.ildar.schoolpoint.education.application.dto.HomeworkResponse;
import ru.ildar.schoolpoint.education.application.dto.HomeworkUpdateRequest;
import ru.ildar.schoolpoint.education.application.dto.ReorderRequest;
import ru.ildar.schoolpoint.education.application.mapper.HomeworkItemMapper;
import ru.ildar.schoolpoint.education.domain.model.Homework;
import ru.ildar.schoolpoint.education.domain.model.HomeworkItem;
import ru.ildar.schoolpoint.education.domain.model.Lesson;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class HomeworkService {

    private final EditableStructureService editableStructureService;
    private final HomeworkCommandService homeworkCommandService;
    private final HomeworkQueryService homeworkQueryService;
    private final HomeworkAuditService homeworkAuditService;
    private final HomeworkItemMapper homeworkItemMapper;

    public HomeworkResponse getByLesson(Long lessonId) {
        return homeworkQueryService.getByLesson(lessonId);
    }

    public HomeworkResponse getById(Long id) {
        return homeworkQueryService.getById(id);
    }

    @Transactional
    public HomeworkResponse create(Long lessonId, Long userId) {
        Lesson lesson = editableStructureService.resolveLesson(lessonId, userId);
        Homework saved = homeworkCommandService.create(lesson, userId);
        homeworkAuditService.recordCreated(saved, userId);
        return homeworkQueryService.toResponse(saved);
    }

    @Transactional
    public HomeworkResponse update(Long id, HomeworkUpdateRequest request, Long userId) {
        Homework homework = editableStructureService.resolveHomework(id, userId);
        Homework saved = homeworkCommandService.update(homework, request, userId);
        homeworkAuditService.recordUpdated(saved, userId);
        return homeworkQueryService.toResponse(saved);
    }

    @Transactional
    public void delete(Long id, Long userId) {
        Homework homework = editableStructureService.resolveHomework(id, userId);
        Homework deleted = homeworkCommandService.delete(homework, userId);
        homeworkAuditService.recordDeleted(deleted, userId);
    }

    @Transactional
    public HomeworkResponse archive(Long id, Long userId) {
        Homework homework = editableStructureService.resolveHomework(id, userId);
        Homework archived = homeworkCommandService.archive(homework, userId);
        homeworkAuditService.recordArchived(archived, userId);
        return homeworkQueryService.toResponse(archived);
    }

    @Transactional
    public HomeworkResponse restore(Long id, Long userId) {
        Homework homework = editableStructureService.resolveHomework(id, userId);
        Homework restored = homeworkCommandService.restore(homework, userId);
        homeworkAuditService.recordRestored(restored, userId);
        return homeworkQueryService.toResponse(restored);
    }

    @Transactional
    public HomeworkItemResponse addItem(Long homeworkId, HomeworkItemCreateRequest request, Long userId) {
        Homework homework = editableStructureService.resolveHomework(homeworkId, userId);
        HomeworkItem saved = homeworkCommandService.addItem(homework, request, userId);
        homeworkAuditService.recordItemAdded(homework, request.getType(), saved.getId(), userId);
        return homeworkItemMapper.toResponse(saved);
    }

    @Transactional
    public void removeItem(Long homeworkId, Long itemId, Long userId) {
        Homework homework = editableStructureService.resolveHomework(homeworkId, userId);
        homeworkCommandService.removeItem(homework, itemId, userId);
        homeworkAuditService.recordItemRemoved(homework, itemId, userId);
    }

    @Transactional
    public void reorderItems(Long homeworkId, ReorderRequest request, Long userId) {
        Homework homework = editableStructureService.resolveHomework(homeworkId, userId);
        int count = homeworkCommandService.reorderItems(homework, request, userId);
        homeworkAuditService.recordItemsReordered(homework, count, userId);
    }
}
