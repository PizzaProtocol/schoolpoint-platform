package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.application.code.TopicCodeGenerator;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

/**
 * Полностью отвечает за создание копии {@link Topic}: генерация code,
 * вычисление sortOrder, подбор уникального имени и построение сущности.
 * <p>
 * <b>Решение:</b> сервис сознательно отделён от {@link TopicFactory}.
 * Дублирование — отдельный бизнес-процесс со своей логикой (уникальное имя,
 * следующий sortOrder, статус DRAFT), поэтому объединение фабрик не выполняется.
 */
@Service
@RequiredArgsConstructor
public class TopicDuplicateService {

    private final EducationTopicRepository topicRepository;
    private final TopicCodeGenerator topicCodeGenerator;
    private final TopicCopyNamingService topicCopyNamingService;

    public Topic duplicate(Topic source, ProgramGradeSubject target, Long userId) {
        String code = topicCodeGenerator.generate();
        String copyTitle = topicCopyNamingService.resolveDuplicateTitle(target.getId(), source.getTitle());
        int nextSortOrder = topicRepository.maxSortOrderByProgramGradeSubjectId(target.getId()) + 1;

        return new Topic(
                target,
                code,
                copyTitle,
                source.getDescription(),
                nextSortOrder,
                source.getEstimatedHours(),
                source.getTargetLessonsCount(),
                source.getVisibilityScope(),
                userId
        );
    }
}