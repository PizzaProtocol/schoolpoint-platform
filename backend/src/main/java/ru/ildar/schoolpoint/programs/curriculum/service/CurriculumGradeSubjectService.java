package ru.ildar.schoolpoint.programs.curriculum.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumGradeSubjectCreateRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumGradeSubjectPatchRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumGradeSubjectRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumGradeSubjectResponse;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumGradeEntity;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumGradeSubjectEntity;
import ru.ildar.schoolpoint.programs.curriculum.repository.CurriculumGradeRepository;
import ru.ildar.schoolpoint.programs.curriculum.repository.CurriculumGradeSubjectRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;

import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class CurriculumGradeSubjectService {

    private final CurriculumGradeSubjectRepository subjectRepository;
    private final CurriculumGradeRepository gradeRepository;
    private final SubjectRepository subjectDictionaryRepository;
    private final Audit audit;

    @Transactional(readOnly = true)
    public CurriculumGradeSubjectResponse findById(Long id) {
        CurriculumGradeSubjectEntity entity = subjectRepository.findDetailedById(id)
                .orElseThrow(() -> new NotFoundException("Curriculum grade subject not found: " + id));
        return toResponse(entity);
    }

    @Transactional(readOnly = true)
    public List<CurriculumGradeSubjectResponse> findByCurriculumGradeId(Long curriculumGradeId) {
        return subjectRepository.findByCurriculumGradeIdOrderBySortOrderAsc(curriculumGradeId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public CurriculumGradeSubjectResponse createByGradeId(Long curriculumGradeId,
                                                           CurriculumGradeSubjectCreateRequest request,
                                                           CurrentUser currentUser) {
        CurriculumGradeEntity grade = gradeRepository.findById(curriculumGradeId)
                .orElseThrow(() -> new NotFoundException(
                        "Curriculum grade not found: " + curriculumGradeId));

        SubjectEntity subject = getSubject(request.subjectId());

        if (!grade.isActive()) {
            throw new BusinessException("Curriculum grade is not active: " + grade.getGradeLevel().getName());
        }

        validateNoDuplicate(curriculumGradeId, request.subjectId());

        int sortOrder = request.sortOrder() != null
                ? request.sortOrder()
                : determineNextSortOrder(curriculumGradeId);

        CurriculumGradeSubjectEntity entity = new CurriculumGradeSubjectEntity(grade, subject, sortOrder);
        CurriculumGradeSubjectEntity saved = subjectRepository.save(entity);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_CREATED, "CURRICULUM_GRADE_SUBJECT", saved.getId().toString(), subject.getName(),
                    ContentDetails.created("CURRICULUM_GRADE_SUBJECT", saved.getId().toString(), subject.getName()))
            .commit();

        log.info("Curriculum grade subject created: id={}, subject={}, gradeId={}",
                saved.getId(), subject.getName(), curriculumGradeId);

        return toResponse(saved);
    }

    @Transactional
    public CurriculumGradeSubjectResponse create(CurriculumGradeSubjectRequest request,
                                                    CurrentUser currentUser) {
        CurriculumGradeEntity grade = gradeRepository.findById(request.curriculumGradeId())
                .orElseThrow(() -> new NotFoundException(
                        "Curriculum grade not found: " + request.curriculumGradeId()));

        SubjectEntity subject = getSubject(request.subjectId());

        if (!grade.isActive()) {
            throw new BusinessException("Curriculum grade is not active: " + grade.getGradeLevel().getName());
        }

        validateNoDuplicate(request.curriculumGradeId(), request.subjectId());

        int sortOrder = request.sortOrder() != null
                ? request.sortOrder()
                : determineNextSortOrder(request.curriculumGradeId());

        CurriculumGradeSubjectEntity entity = new CurriculumGradeSubjectEntity(grade, subject, sortOrder);
        CurriculumGradeSubjectEntity saved = subjectRepository.save(entity);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_CREATED, "CURRICULUM_GRADE_SUBJECT", saved.getId().toString(), subject.getName(),
                    ContentDetails.created("CURRICULUM_GRADE_SUBJECT", saved.getId().toString(), subject.getName()))
            .commit();

        log.info("Curriculum grade subject created: id={}, subject={}, gradeId={}",
                saved.getId(), subject.getName(), request.curriculumGradeId());

        return toResponse(saved);
    }

    @Transactional
    public CurriculumGradeSubjectResponse archive(Long id, CurrentUser currentUser) {
        CurriculumGradeSubjectEntity entity = getCurriculumGradeSubject(id);

        entity.archive();
        CurriculumGradeSubjectEntity saved = subjectRepository.save(entity);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_ARCHIVED, "CURRICULUM_GRADE_SUBJECT", saved.getId().toString(), saved.getSubject().getName(),
                    ContentDetails.archived("CURRICULUM_GRADE_SUBJECT", saved.getId().toString(), saved.getSubject().getName()))
            .commit();

        return toResponse(saved);
    }

    @Transactional
    public CurriculumGradeSubjectResponse restore(Long id, CurrentUser currentUser) {
        CurriculumGradeSubjectEntity entity = getCurriculumGradeSubject(id);

        entity.restore();
        CurriculumGradeSubjectEntity saved = subjectRepository.save(entity);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_RESTORED, "CURRICULUM_GRADE_SUBJECT", saved.getId().toString(), saved.getSubject().getName(),
                    ContentDetails.restored("CURRICULUM_GRADE_SUBJECT", saved.getId().toString(), saved.getSubject().getName()))
            .commit();

        return toResponse(saved);
    }

    @Transactional
    public CurriculumGradeSubjectResponse updateSortOrder(Long id,
                                                           CurriculumGradeSubjectPatchRequest request,
                                                           CurrentUser currentUser) {
        CurriculumGradeSubjectEntity entity = getCurriculumGradeSubject(id);

        if (request.subjectId() != null) {
            SubjectEntity newSubject = getSubject(request.subjectId());
            if (!entity.getSubject().getId().equals(request.subjectId())) {
                validateNoDuplicate(entity.getCurriculumGrade().getId(), request.subjectId());
            }
            entity.updateSubject(newSubject);
        }

        if (request.sortOrder() != null) {
            entity.updateSortOrder(request.sortOrder());
        }

        CurriculumGradeSubjectEntity saved = subjectRepository.save(entity);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_UPDATED, "CURRICULUM_GRADE_SUBJECT", saved.getId().toString(), saved.getSubject().getName(),
                    ContentDetails.updated("CURRICULUM_GRADE_SUBJECT", saved.getId().toString(), saved.getSubject().getName()))
            .commit();

        return toResponse(saved);
    }

    @Transactional
    public void delete(Long id, CurrentUser currentUser) {
        CurriculumGradeSubjectEntity entity = getCurriculumGradeSubject(id);

        subjectRepository.deleteById(id);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_DELETED, "CURRICULUM_GRADE_SUBJECT", id.toString(), entity.getSubject().getName(),
                    ContentDetails.deleted("CURRICULUM_GRADE_SUBJECT", id.toString(), entity.getSubject().getName()))
            .commit();

        log.info("Curriculum grade subject deleted: id={}, subject={}",
                id, entity.getSubject().getName());
    }

    private CurriculumGradeSubjectEntity getCurriculumGradeSubject(Long id) {
        return subjectRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Curriculum grade subject not found: " + id));
    }

    private SubjectEntity getSubject(Long subjectId) {
        return subjectDictionaryRepository.findById(subjectId)
                .orElseThrow(() -> new NotFoundException("Subject not found: " + subjectId));
    }

    private void validateNoDuplicate(Long curriculumGradeId, Long subjectId) {
        if (subjectRepository.existsByCurriculumGradeIdAndSubjectId(curriculumGradeId, subjectId)) {
            throw new BusinessException("This subject is already added to this curriculum grade");
        }
    }

    private int determineNextSortOrder(Long curriculumGradeId) {
        return subjectRepository.findMaxSortOrderByCurriculumGradeId(curriculumGradeId)
                .map(max -> max + 1)
                .orElse(0);
    }

    private CurriculumGradeSubjectResponse toResponse(CurriculumGradeSubjectEntity entity) {
        return new CurriculumGradeSubjectResponse(
                entity.getId(),
                entity.getCurriculumGrade().getId(),
                entity.getSubject().getId(),
                entity.getSubject().getName(),
                entity.getSortOrder(),
                entity.isActive(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }
}
