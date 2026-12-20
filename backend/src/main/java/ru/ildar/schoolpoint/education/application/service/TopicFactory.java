package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.education.application.code.TopicCodeGenerator;
import ru.ildar.schoolpoint.education.application.dto.TopicCreateRequest;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;

/**
 * Фабрика создания нового {@link Topic}.
 * <p>
 * Отвечает только за сценарий «новая тема из запроса клиента».
 * <p>
 * <b>Решение:</b> создание копии вынесено в отдельный
 * {@link TopicDuplicateService}. Дублирование — самостоятельный бизнес-сценарий
 * (генерация code, подбор уникального имени, вычисление следующего sortOrder),
 * поэтому объединение двух фабрик не выполняется.
 */
@Service
@RequiredArgsConstructor
public class TopicFactory {

    private final TopicCodeGenerator topicCodeGenerator;

    public Topic create(ProgramGradeSubject programGradeSubject, TopicCreateRequest request, Long userId) {
        return new Topic(
                programGradeSubject,
                topicCodeGenerator.generate(),
                request.getTitle(),
                request.getDescription(),
                request.getSortOrder(),
                request.getEstimatedHours(),
                request.getTargetLessonsCount(),
                VisibilityScope.PRIVATE,
                userId
        );
    }
}