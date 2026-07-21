package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.dictionary.subject.entity.SubjectEntity;
import ru.ildar.schoolpoint.dictionary.subject.repository.DictionarySubjectRepository;
import ru.ildar.schoolpoint.education.application.dto.*;
import ru.ildar.schoolpoint.education.application.mapper.GradeSubjectMapper;
import ru.ildar.schoolpoint.education.domain.model.GradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationGradeSubjectRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;

@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class GradeSubjectService {

    private final EducationGradeSubjectRepository gradeSubjectRepository;
    private final EducationProgramRepository programRepository;
    private final DictionarySubjectRepository subjectRepository;
    private final GradeLevelRepository gradeRepository;
    private final GradeSubjectMapper gradeSubjectMapper;
    private final Audit audit;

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

    @Transactional
    public GradeSubjectResponse create(GradeSubjectCreateRequest request, Long userId) {
        Program program = null;
        if (request.getProgramId() != null) {
            program = programRepository.findByIdAndIsDeletedFalse(request.getProgramId())
                    .orElseThrow(() -> new NotFoundException("Program not found: " + request.getProgramId()));
        }

        SubjectEntity subject = subjectRepository.findByIdAndIsDeletedFalse(request.getSubjectId())
                .orElseThrow(() -> new NotFoundException("Subject not found: " + request.getSubjectId()));

        GradeLevelEntity grade = gradeRepository.findById(request.getGradeId())
                .orElseThrow(() -> new NotFoundException("Grade not found: " + request.getGradeId()));

        Long programId = program != null ? program.getId() : null;
        validateProgramCodeUniqueness(programId, request.getCode(), null);
        validateSubjectGradeUniqueness(request.getSubjectId(), request.getGradeId(), null);

        GradeSubject gradeSubject = new GradeSubject(
            program,
            subject,
            grade,
            request.getCode(),
            request.getTitle(),
            request.getDescription(),
            request.getSortOrder(),
            userId
        );

        GradeSubject saved = gradeSubjectRepository.save(gradeSubject);
        log.info("Created GradeSubject: id={}, programId={}, subjectId={}, gradeId={}, createdBy={}",
                saved.getId(), programId, request.getSubjectId(), request.getGradeId(), userId);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_CREATED, "CURRICULUM_GRADE_SUBJECT", String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.created("CURRICULUM_GRADE_SUBJECT", String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return gradeSubjectMapper.toResponse(saved);
    }

    @Transactional
    public GradeSubjectResponse update(Long id, GradeSubjectUpdateRequest request, Long userId) {
        GradeSubject gradeSubject = gradeSubjectRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("GradeSubject not found: " + id));

        gradeSubject.update(
            request.getTitle(),
            request.getDescription(),
            request.getSortOrder(),
            userId
        );

        GradeSubject saved = gradeSubjectRepository.save(gradeSubject);
        log.info("Updated GradeSubject: id={}, updatedBy={}", saved.getId(), userId);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_UPDATED, "CURRICULUM_GRADE_SUBJECT", String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.updated("CURRICULUM_GRADE_SUBJECT", String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return gradeSubjectMapper.toResponse(saved);
    }

    @Transactional
    public void delete(Long id, Long userId) {
        GradeSubject gradeSubject = gradeSubjectRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("GradeSubject not found: " + id));

        gradeSubject.markDeleted(userId);
        gradeSubjectRepository.save(gradeSubject);
        log.info("Deleted GradeSubject: id={}, deletedBy={}", id, userId);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_DELETED, "CURRICULUM_GRADE_SUBJECT", String.valueOf(id), gradeSubject.getTitle(),
                    ContentDetails.deleted("CURRICULUM_GRADE_SUBJECT", String.valueOf(id), gradeSubject.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    private void validateProgramCodeUniqueness(Long programId, String code, Long excludeId) {
        if (programId == null || code == null) {
            return;
        }
        boolean exists;
        if (excludeId == null) {
            exists = gradeSubjectRepository.existsByProgramIdAndCodeAndIsDeletedFalse(programId, code);
        } else {
            exists = gradeSubjectRepository.existsByProgramIdAndCodeAndIdNotAndIsDeletedFalse(programId, code, excludeId);
        }
        if (exists) {
            throw new BusinessException(
                    "GradeSubject with code '" + code + "' already exists in program " + programId + ".");
        }
    }

    private void validateSubjectGradeUniqueness(Long subjectId, Long gradeId, Long excludeId) {
        if (subjectId == null || gradeId == null) {
            return;
        }
        boolean exists;
        if (excludeId == null) {
            exists = gradeSubjectRepository.existsBySubjectIdAndGradeIdAndIsDeletedFalse(subjectId, gradeId);
        } else {
            exists = gradeSubjectRepository.existsBySubjectIdAndGradeIdAndIdNotAndIsDeletedFalse(subjectId, gradeId, excludeId);
        }
        if (exists) {
            throw new BusinessException(
                    "GradeSubject already exists for subjectId=" + subjectId + " and gradeId=" + gradeId + ".");
        }
    }
}
