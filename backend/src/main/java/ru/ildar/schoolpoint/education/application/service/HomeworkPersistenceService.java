package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.domain.model.Homework;
import ru.ildar.schoolpoint.education.domain.model.HomeworkItem;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationHomeworkItemRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationHomeworkRepository;

import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class HomeworkPersistenceService {

    private final EducationHomeworkRepository homeworkRepository;
    private final EducationHomeworkItemRepository homeworkItemRepository;

    public Homework save(Homework homework) {
        return homeworkRepository.save(homework);
    }

    public Optional<Homework> findByIdAndNotDeleted(Long id) {
        return homeworkRepository.findByIdAndIsDeletedFalse(id);
    }

    public Optional<Homework> findByLessonIdAndNotDeleted(Long lessonId) {
        return homeworkRepository.findByLessonIdAndIsDeletedFalse(lessonId);
    }

    public boolean existsActiveByLessonId(Long lessonId) {
        return homeworkRepository.existsByLessonIdAndIsDeletedFalse(lessonId);
    }

    public HomeworkItem saveItem(HomeworkItem item) {
        return homeworkItemRepository.save(item);
    }

    public List<HomeworkItem> saveAllItems(List<HomeworkItem> items) {
        return homeworkItemRepository.saveAll(items);
    }

    public Optional<HomeworkItem> findItemByIdAndNotDeleted(Long id) {
        return homeworkItemRepository.findByIdAndIsDeletedFalse(id);
    }

    public Optional<HomeworkItem> findItemByIdAndHomeworkIdAndNotDeleted(Long id, Long homeworkId) {
        return homeworkItemRepository.findByIdAndHomeworkIdAndIsDeletedFalse(id, homeworkId);
    }

    public List<HomeworkItem> findActiveItemsByHomeworkOrdered(Long homeworkId) {
        return homeworkItemRepository.findByHomeworkIdAndIsDeletedFalseOrderBySortOrderAsc(homeworkId);
    }

    public boolean existsActiveExerciseInHomework(Long homeworkId, Long exerciseId) {
        return homeworkItemRepository.existsByHomeworkIdAndExerciseIdAndIsDeletedFalse(homeworkId, exerciseId);
    }

    public boolean existsActiveTestInHomework(Long homeworkId, java.util.UUID testId) {
        return homeworkItemRepository.existsByHomeworkIdAndTestIdAndIsDeletedFalse(homeworkId, testId);
    }

    public int countActiveItems(Long homeworkId) {
        return (int) homeworkItemRepository.countByHomeworkIdAndIsDeletedFalse(homeworkId);
    }

    public int maxSortOrderByHomeworkId(Long homeworkId) {
        return homeworkItemRepository.maxSortOrderByHomeworkId(homeworkId);
    }
}
