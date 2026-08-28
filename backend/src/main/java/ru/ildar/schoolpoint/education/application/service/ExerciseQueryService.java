package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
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
@Transactional(readOnly = true)
public class ExerciseQueryService {

    private final ExerciseRepository exerciseRepository;
    private final ExerciseMapper exerciseMapper;

    public Page<ExerciseResponse> findAll(Pageable pageable) {
        return exerciseRepository.findByIsDeletedFalseOrderByCreatedAtDesc(pageable)
                .map(exerciseMapper::toResponse);
    }

    public Page<ExerciseResponse> search(String search, Pageable pageable) {
        String searchPattern = search != null ? "%" + search.toLowerCase() + "%" : null;
        return exerciseRepository.searchByTitleOrCode(searchPattern, pageable)
                .map(exerciseMapper::toResponse);
    }

    public Page<ExerciseResponse> findByFilters(String search, ExerciseType type,
                                                 ContentDifficulty difficulty, ExerciseStatus status,
                                                 Long topicId, Pageable pageable) {
        String searchPattern = search != null ? "%" + search.toLowerCase() + "%" : null;
        return exerciseRepository.findByFiltersWithSearch(searchPattern, type, difficulty, status, topicId, pageable)
                .map(exerciseMapper::toResponse);
    }

    public ExerciseResponse findById(Long id) {
        Exercise exercise = exerciseRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new IllegalArgumentException("Exercise not found with id: " + id));
        return exerciseMapper.toResponse(exercise);
    }

    public ExerciseResponse toResponse(Exercise exercise) {
        return exerciseMapper.toResponse(exercise);
    }
}
