package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.dto.ExerciseCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ExerciseResponse;
import ru.ildar.schoolpoint.education.application.dto.ExerciseUpdateRequest;
import ru.ildar.schoolpoint.education.application.mapper.ExerciseMapper;
import ru.ildar.schoolpoint.education.domain.model.ContentDifficulty;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.ExerciseStatus;
import ru.ildar.schoolpoint.education.domain.model.ExerciseType;
import ru.ildar.schoolpoint.education.infrastructure.repository.ExerciseRepository;

@Service
@RequiredArgsConstructor
@Transactional
public class ExerciseCommandService {

    private static final Logger log = LoggerFactory.getLogger(ExerciseCommandService.class);

    private final ExerciseRepository exerciseRepository;
    private final ExerciseMapper exerciseMapper;

    public ExerciseResponse create(ExerciseCreateRequest request, Long userId) {
        String code = generateCode();

        ExerciseType exerciseType = ExerciseType.valueOf(request.getExerciseType());
        ContentDifficulty difficulty = request.getDifficulty() != null
                ? ContentDifficulty.valueOf(request.getDifficulty())
                : null;

        Exercise exercise = new Exercise(
                code,
                request.getTitle(),
                request.getDescription(),
                exerciseType,
                difficulty,
                request.getBasePoints(),
                request.getTopicId(),
                userId
        );

        if (request.getContent() != null) {
            exercise.setContent(request.getContent());
        }

        Exercise saved = exerciseRepository.save(exercise);
        log.info("Exercise created: id={}, code={}, title={}", saved.getId(), saved.getCode(), saved.getTitle());
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse update(Long id, ExerciseUpdateRequest request, Long userId) {
        Exercise exercise = exerciseRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new IllegalArgumentException("Exercise not found with id: " + id));

        ExerciseType exerciseType = ExerciseType.valueOf(request.getExerciseType());
        ContentDifficulty difficulty = request.getDifficulty() != null
                ? ContentDifficulty.valueOf(request.getDifficulty())
                : null;

        exercise.update(
                request.getTitle(),
                request.getDescription(),
                exerciseType,
                difficulty,
                request.getBasePoints(),
                request.getTopicId(),
                userId
        );

        if (request.getContent() != null) {
            exercise.setContent(request.getContent());
        }

        Exercise saved = exerciseRepository.save(exercise);
        log.info("Exercise updated: id={}, title={}", saved.getId(), saved.getTitle());
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse publish(Long id, Long userId) {
        Exercise exercise = exerciseRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new IllegalArgumentException("Exercise not found with id: " + id));

        exercise.publish(userId);
        Exercise saved = exerciseRepository.save(exercise);
        log.info("Exercise published: id={}", saved.getId());
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse unpublish(Long id, Long userId) {
        Exercise exercise = exerciseRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new IllegalArgumentException("Exercise not found with id: " + id));

        exercise.unpublish(userId);
        Exercise saved = exerciseRepository.save(exercise);
        log.info("Exercise unpublished: id={}", saved.getId());
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse archive(Long id, Long userId) {
        Exercise exercise = exerciseRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new IllegalArgumentException("Exercise not found with id: " + id));

        exercise.archive(userId);
        Exercise saved = exerciseRepository.save(exercise);
        log.info("Exercise archived: id={}", saved.getId());
        return exerciseMapper.toResponse(saved);
    }

    public ExerciseResponse restore(Long id, Long userId) {
        Exercise exercise = exerciseRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Exercise not found with id: " + id));

        exercise.restore(userId);
        Exercise saved = exerciseRepository.save(exercise);
        log.info("Exercise restored: id={}", saved.getId());
        return exerciseMapper.toResponse(saved);
    }

    public void delete(Long id, Long userId) {
        Exercise exercise = exerciseRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new IllegalArgumentException("Exercise not found with id: " + id));

        exercise.markDeleted(userId);
        exerciseRepository.save(exercise);
        log.info("Exercise soft-deleted: id={}", id);
    }

    public void incrementUsageCount(Long exerciseId) {
        Exercise exercise = exerciseRepository.findById(exerciseId)
                .orElseThrow(() -> new IllegalArgumentException("Exercise not found with id: " + exerciseId));
        exercise.incrementUsageCount();
        exerciseRepository.save(exercise);
    }

    public void decrementUsageCount(Long exerciseId) {
        Exercise exercise = exerciseRepository.findById(exerciseId)
                .orElseThrow(() -> new IllegalArgumentException("Exercise not found with id: " + exerciseId));
        exercise.decrementUsageCount();
        exerciseRepository.save(exercise);
    }

    private String generateCode() {
        long count = exerciseRepository.count();
        return String.format("EXC-%06d", count + 1);
    }
}
