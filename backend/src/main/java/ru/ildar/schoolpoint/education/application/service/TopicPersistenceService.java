package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

import java.util.List;

/**
 * Единственный персистентный фасад агрегата {@link Topic}.
 * <p>
 * Инкапсулирует <b>все</b> операции JPA-сохранения {@link Topic}.
 * Бизнес-сервисы не знают репозиторий и не вызывают {@code save/saveAll}
 * напрямую.
 */
@Service
@RequiredArgsConstructor
public class TopicPersistenceService {

    private final EducationTopicRepository topicRepository;

    public Topic save(Topic topic) {
        return topicRepository.save(topic);
    }

    public List<Topic> saveAll(List<Topic> topics) {
        return topicRepository.saveAll(topics);
    }

    public List<Topic> findActiveByProgramGradeSubjectOrdered(Long subjectId) {
        return topicRepository.findByProgramGradeSubjectIdAndIsDeletedFalseOrderBySortOrderAsc(subjectId);
    }
}