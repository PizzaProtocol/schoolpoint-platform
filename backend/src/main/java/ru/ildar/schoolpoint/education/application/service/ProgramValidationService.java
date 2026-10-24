package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

/**
 * Бизнес-правила удаления {@link Program} (Phase 5.7).
 * <p>
 * Удаление программы — soft-delete: программа с активным содержимым
 * отклоняется бизнес-ошибкой (как Topic/Lesson через
 * {@link ResourceHasActiveChildrenException}), без активного содержимого —
 * помечается удалённой через {@code markDeleted} (восстановление штатным
 * restore). Дочерние агрегаты имеют собственный lifecycle и никогда не
 * удаляются вместе с программой; LessonDocument/Homework/MediaAsset
 * остаются нетронутыми, их защита — существующие механизмы.
 * <p>
 * Инкапсулирует проверки-инварианты; командные сервисы не знают деталей
 * проверок (конвенция модулей Topic/Lesson).
 */
@Service
@RequiredArgsConstructor
public class ProgramValidationService {

    public static final String PROGRAM_DELETE_PUBLISHED_FORBIDDEN = "PROGRAM_DELETE_PUBLISHED_FORBIDDEN";

    private final EducationTopicRepository topicRepository;
    private final EducationLessonRepository lessonRepository;

    /**
     * Проверяет, что программу можно удалить.
     * <p>
     * Порядок безопасен семантически: сначала защита опубликованной программы,
     * затем проверка активного содержимого. Активным считается любой неудалённый
     * топик/урок независимо от статуса (archived/published блокируют так же,
     * как у Topic/Lesson — только isDeleted снимает блок).
     */
    public void validateDelete(Program program) {
        if (program.isPublished()) {
            throw new ConflictException(
                    "Published programs cannot be deleted. Archive the program or create a draft.",
                    PROGRAM_DELETE_PUBLISHED_FORBIDDEN);
        }
        if (topicRepository.existsByProgramIdAndIsDeletedFalse(program.getId())) {
            throw new ResourceHasActiveChildrenException(
                    "Program", "Topic",
                    "Cannot delete program: it has active topics. Delete them first.");
        }
        if (lessonRepository.existsByProgramIdAndIsDeletedFalse(program.getId())) {
            throw new ResourceHasActiveChildrenException(
                    "Program", "Lesson",
                    "Cannot delete program: it has active lessons. Delete them first.");
        }
    }
}
