package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.LessonDraftResponse;
import ru.ildar.schoolpoint.education.application.dto.LessonReadinessSummaryResponse;
import ru.ildar.schoolpoint.education.application.dto.LessonResponse;
import ru.ildar.schoolpoint.education.application.mapper.LessonMapper;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;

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
    private final LessonReadinessSummaryService readinessSummaryService;

    public Page<LessonResponse> findByTopic(Long topicId, String search, Pageable pageable) {
        String searchPattern = search != null ? "%" + search.toLowerCase(Locale.ROOT) + "%" : null;
        Page<Lesson> lessons = lessonRepository.searchByTopicId(topicId, searchPattern, pageable);
        if (!lessons.hasContent()) {
            return lessons.map(lessonMapper::toResponse);
        }
        Map<Long, LessonReadinessSummaryResponse> summaries =
                readinessSummaryService.summariesFor(lessonIds(lessons.getContent()));
        return new org.springframework.data.domain.PageImpl<>(
                lessons.getContent().stream()
                        .map(lesson -> withSummary(lessonMapper.toResponse(lesson),
                                summaries.get(lesson.getId())))
                        .toList(),
                pageable, lessons.getTotalElements());
    }

    public LessonResponse findById(Long topicId, Long id) {
        return toResponse(requireLesson(topicId, id));
    }

    public LessonResponse toResponse(Lesson lesson) {
        LessonResponse response = lessonMapper.toResponse(lesson);
        return withSummary(response,
                readinessSummaryService.summariesFor(List.of(lesson.getId())).get(lesson.getId()));
    }

    public Page<LessonDraftResponse> findDraftLessons(
            Long userId, Pageable pageable, boolean unfinishedOnly) {

        if (!unfinishedOnly) {
            Page<Lesson> lessons = lessonRepository.findDraftLessonsByUserId(userId, pageable);
            if (!lessons.hasContent()) {
                return lessons.map(lessonMapper::toDraftResponse);
            }
            Map<Long, LessonReadinessSummaryResponse> summaries =
                    readinessSummaryService.summariesFor(lessonIds(lessons.getContent()));
            return new PageImpl<>(
                    lessons.getContent().stream()
                            .map(lesson -> withSummary(lessonMapper.toDraftResponse(lesson),
                                    summaries.get(lesson.getId())))
                            .toList(),
                    pageable, lessons.getTotalElements());
        }

        List<Lesson> candidates = lessonRepository
                .findDraftLessonsByUserId(userId, Pageable.unpaged())
                .getContent();
        if (candidates.isEmpty()) {
            return Page.empty(pageable);
        }

        Map<Long, LessonReadinessSummaryResponse> summaries =
                readinessSummaryService.summariesFor(lessonIds(candidates));

        List<LessonDraftResponse> filtered = candidates.stream()
                .map(lesson -> withSummary(lessonMapper.toDraftResponse(lesson),
                        summaries.get(lesson.getId())))
                .filter(response -> needsWork(response.getReadinessSummary()))
                .sorted(Comparator
                        .comparing(LessonDraftResponse::getUpdatedAt,
                                Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(LessonDraftResponse::getId, Comparator.reverseOrder()))
                .toList();

        int from = (int) Math.min(pageable.getOffset(), filtered.size());
        int to = (int) Math.min(from + pageable.getPageSize(), filtered.size());
        return new PageImpl<>(filtered.subList(from, to), pageable, filtered.size());
    }

    private static boolean needsWork(LessonReadinessSummaryResponse summary) {
        if (summary == null) {
            return true;
        }
        int required = summary.getRequired() == null ? 0 : summary.getRequired();
        int actual = summary.getActual() == null ? 0 : summary.getActual();
        return !Boolean.TRUE.equals(summary.getSystemReady())
                || actual < required
                || !Boolean.TRUE.equals(summary.getAuthorReady());
    }

    private static List<Long> lessonIds(List<Lesson> lessons) {
        return lessons.stream().map(Lesson::getId).toList();
    }

    private static LessonResponse withSummary(LessonResponse response,
                                              LessonReadinessSummaryResponse summary) {
        response.setReadinessSummary(summary);
        return response;
    }

    private static LessonDraftResponse withSummary(LessonDraftResponse response,
                                                   LessonReadinessSummaryResponse summary) {
        response.setReadinessSummary(summary);
        return response;
    }

    private Lesson requireLesson(Long topicId, Long id) {
        return lessonRepository.findByIdAndTopicIdAndIsDeletedFalse(id, topicId)
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + id + " in topic " + topicId));
    }
}