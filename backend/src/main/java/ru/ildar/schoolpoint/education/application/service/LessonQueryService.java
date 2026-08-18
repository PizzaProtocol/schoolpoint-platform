package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.LessonDraftResponse;
import ru.ildar.schoolpoint.education.application.dto.LessonResponse;
import ru.ildar.schoolpoint.education.application.mapper.LessonMapper;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

import java.util.Locale;

/**
 * Единственное место построения {@link LessonResponse} (CQRS: read side).
 * <p>
 * Отвечает только за чтение уроков. Командные сервисы не знают деталей
 * построения DTO и не работают с репозиторием напрямую.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class LessonQueryService {

    private final EducationLessonRepository lessonRepository;
    private final LessonMapper lessonMapper;

    public Page<LessonResponse> findByTopic(Long topicId, String search, Pageable pageable) {
        String searchPattern = search != null ? "%" + search.toLowerCase(Locale.ROOT) + "%" : null;
        return lessonRepository.searchByTopicId(topicId, searchPattern, pageable)
                .map(lessonMapper::toResponse);
    }

    public LessonResponse findById(Long topicId, Long id) {
        return toResponse(requireLesson(topicId, id));
    }

    public LessonResponse toResponse(Lesson lesson) {
        return lessonMapper.toResponse(lesson);
    }

    public Page<LessonDraftResponse> findDraftLessons(Long userId, Pageable pageable) {
        return lessonRepository.findDraftLessonsByUserId(userId, pageable)
                .map(lessonMapper::toDraftResponse);
    }

    private Lesson requireLesson(Long topicId, Long id) {
        return lessonRepository.findByIdAndTopicIdAndIsDeletedFalse(id, topicId)
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + id + " in topic " + topicId));
    }
}