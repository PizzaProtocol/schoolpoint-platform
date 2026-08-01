package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.GradeSubjectResponse;
import ru.ildar.schoolpoint.education.application.mapper.GradeSubjectMapper;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationGradeSubjectRepository;

/**
 * @deprecated Legacy read-only service for {@code GradeSubject}.
 * <p>
 * GradeSubject is legacy data kept for backward compatibility only.
 * All write operations (create, bulk create, update, delete) are forbidden.
 * New code must use ProgramGradeSubject → Curriculum → Topic hierarchy.
 * <p>
 * Will be removed entirely after full migration of dependent code.
 */
@Deprecated(forRemoval = true)
@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class GradeSubjectService {

    private final EducationGradeSubjectRepository gradeSubjectRepository;
    private final GradeSubjectMapper gradeSubjectMapper;

    public Page<GradeSubjectResponse> search(String search, Pageable pageable) {
        return gradeSubjectRepository.search(search, pageable)
                .map(gradeSubjectMapper::toResponse);
    }

    public Page<GradeSubjectResponse> findByProgram(Long programId, Pageable pageable) {
        return gradeSubjectRepository.findByProgramIdAndIsDeletedFalse(programId, pageable)
                .map(gradeSubjectMapper::toResponse);
    }

    public GradeSubjectResponse findById(Long id) {
        return gradeSubjectRepository.findByIdAndIsDeletedFalse(id)
                .map(gradeSubjectMapper::toResponse)
                .orElseThrow(() -> new NotFoundException("GradeSubject not found: " + id));
    }
}
