package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.TopicResponse;
import ru.ildar.schoolpoint.education.application.mapper.TopicMapper;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.domain.model.TopicStatus;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Единственное место построения {@link TopicResponse} (CQRS: read side).
 * <p>
 * Отвечает только за чтение тем и агрегацию счётчиков уроков и активностей.
 * Командные сервисы не знают деталей построения DTO.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TopicQueryService {

    private final EducationTopicRepository topicRepository;
    private final EducationLessonRepository lessonRepository;
    private final EducationActivityRepository activityRepository;
    private final TopicMapper topicMapper;

    public Page<TopicResponse> findTopics(Long subjectId, String search, TopicStatus status, Pageable pageable) {
        Page<Topic> page;
        if (search == null && status == null) {
            page = topicRepository.findAllBySubject(subjectId, pageable);
        } else if (search == null) {
            page = topicRepository.findAllBySubjectAndStatus(subjectId, status, pageable);
        } else if (status == null) {
            page = topicRepository.findAllBySubjectAndText(subjectId, search, pageable);
        } else {
            page = topicRepository.findAllBySubjectTextAndStatus(subjectId, search, status, pageable);
        }
        return new PageImpl<>(enrichTopics(page.getContent()), pageable, page.getTotalElements());
    }

    public TopicResponse findById(Long subjectId, Long id) {
        return toResponse(findTopicInProgramGradeSubject(subjectId, id));
    }

    public TopicResponse toResponse(Topic topic) {
        TopicResponse response = topicMapper.toResponse(topic);
        response.setLessonCount((int) lessonRepository.countByTopicIdAndIsDeletedFalse(topic.getId()));
        response.setActivityCount((int) activityRepository.countByLessonTopicIdAndIsDeletedFalse(topic.getId()));
        return response;
    }

    public List<TopicResponse> enrichTopics(List<Topic> topics) {
        if (topics.isEmpty()) {
            return List.of();
        }
        List<Long> ids = topics.stream().map(Topic::getId).toList();
        Map<Long, Long> lessonCounts = toCountMap(lessonRepository.countByTopicIdsGrouped(ids));
        Map<Long, Long> activityCounts = toCountMap(activityRepository.countByTopicIdsGrouped(ids));
        return topics.stream()
                .map(t -> {
                    TopicResponse response = topicMapper.toResponse(t);
                    response.setLessonCount(lessonCounts.getOrDefault(t.getId(), 0L).intValue());
                    response.setActivityCount(activityCounts.getOrDefault(t.getId(), 0L).intValue());
                    return response;
                })
                .toList();
    }

    private Topic findTopicInProgramGradeSubject(Long subjectId, Long topicId) {
        return topicRepository.findByIdAndProgramGradeSubjectIdAndIsDeletedFalse(topicId, subjectId)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + topicId));
    }

    private static Map<Long, Long> toCountMap(List<Object[]> rows) {
        return rows.stream().collect(Collectors.toMap(
                row -> (Long) row[0],
                row -> (Long) row[1],
                Long::sum
        ));
    }
}