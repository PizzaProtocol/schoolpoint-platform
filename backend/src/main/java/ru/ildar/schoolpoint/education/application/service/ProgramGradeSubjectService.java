package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectResponse;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectUpdateRequest;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;

import static ru.ildar.schoolpoint.audit.model.AuditEventType.CURRICULUM_GRADE_SUBJECT_CREATED;
import static ru.ildar.schoolpoint.audit.model.AuditEventType.CURRICULUM_GRADE_SUBJECT_CREATE_FAILED;
import static ru.ildar.schoolpoint.audit.model.AuditEventType.CURRICULUM_GRADE_SUBJECT_DELETED;
import static ru.ildar.schoolpoint.audit.model.AuditEventType.CURRICULUM_GRADE_SUBJECT_UPDATE_FAILED;
import static ru.ildar.schoolpoint.audit.model.AuditEventType.CURRICULUM_GRADE_SUBJECT_UPDATED;

/**
 * Ресурсный CRUD для {@link ProgramGradeSubject} — предмета, назначенного
 * конкретному классу конкретной образовательной программы.
 * <p>
 * ProgramGradeSubject — единственный источник истины о составе предметов
 * класса программы (Program → ProgramGrade → ProgramGradeSubject).
 * Справочник предметов (SubjectDictionary) не знает о классах.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProgramGradeSubjectService {

    private static final String RESOURCE_TYPE = "PROGRAM_GRADE_SUBJECT";

    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
    private final ProgramGradeRepository programGradeRepository;
    private final EducationTopicRepository topicRepository;
    private final SubjectRepository subjectRepository;
    private final ProgramStructureEditPolicy programStructureEditPolicy;
    private final Audit audit;

    public Page<ProgramGradeSubjectResponse> search(
            Long programId,
            Long programGradeId,
            Long gradeLevelId,
            Long subjectId,
            Boolean isActive,
            Pageable pageable
    ) {
        return programGradeSubjectRepository
                .search(programId, programGradeId, gradeLevelId, subjectId, isActive, pageable)
                .map(this::toResponse);
    }

    public ProgramGradeSubjectResponse getById(Long id) {
        return toResponse(findNotDeleted(id));
    }

    @Transactional
    public ProgramGradeSubjectResponse create(ProgramGradeSubjectCreateRequest request, Long userId) {
        ProgramGrade grade = requireProgramGrade(request.programGradeId());
        programStructureEditPolicy.requireStructureEditable(grade.getProgram());
        SubjectEntity subject = requireSubject(request.subjectId());

        if (programGradeSubjectRepository
                .existsByProgramGradeIdAndSubjectIdAndIsDeletedFalse(grade.getId(), subject.getId())) {
            throw new ConflictException(
                    "Subject '" + subject.getName() + "' is already assigned to program grade "
                            + grade.getId(),
                    "PROGRAM_GRADE_SUBJECT_DUPLICATE");
        }

        try {
            ProgramGradeSubject pgs = createInternal(grade, subject, request.sortOrder(), request.active(), userId);

            audit.record()
                    .custom(CURRICULUM_GRADE_SUBJECT_CREATED, RESOURCE_TYPE,
                            pgs.getId().toString(), subject.getName(),
                            ContentDetails.created(RESOURCE_TYPE, pgs.getId().toString(), subject.getName()))
                    .by(userId, null, null, null)
                    .commit();

            log.info("ProgramGradeSubject created: id={} programGradeId={} subjectId={} sortOrder={} userId={}",
                    pgs.getId(), grade.getId(), subject.getId(), pgs.getSortOrder(), userId);

            return toResponse(pgs);
        } catch (DataIntegrityViolationException e) {
            audit.record()
                    .custom(CURRICULUM_GRADE_SUBJECT_CREATE_FAILED, RESOURCE_TYPE,
                            null, subject.getName(),
                            ContentDetails.of(RESOURCE_TYPE, null, subject.getName(), "CREATE_FAILED"))
                    .by(userId, null, null, null)
                    .commit();
            throw new ConflictException(
                    "Subject '" + subject.getName() + "' is already assigned to program grade "
                            + grade.getId(),
                    "PROGRAM_GRADE_SUBJECT_DUPLICATE");
        }
    }

    @Transactional
    public ProgramGradeSubjectResponse update(Long id, ProgramGradeSubjectUpdateRequest request, Long userId) {
        ProgramGradeSubject entity = findNotDeleted(id);
        programStructureEditPolicy.requireStructureEditable(entity.getProgramGrade().getProgram());

        entity.update(request.sortOrder(), request.active(), userId);

        try {
            ProgramGradeSubject saved = programGradeSubjectRepository.save(entity);

            audit.record()
                    .custom(CURRICULUM_GRADE_SUBJECT_UPDATED, RESOURCE_TYPE,
                            saved.getId().toString(), saved.getSubject().getName(),
                            ContentDetails.updated(RESOURCE_TYPE, saved.getId().toString(),
                                    saved.getSubject().getName()))
                    .by(userId, null, null, null)
                    .commit();

            log.info("ProgramGradeSubject updated: id={} sortOrder={} isActive={} userId={}",
                    saved.getId(), saved.getSortOrder(), saved.getIsActive(), userId);

            return toResponse(saved);
        } catch (DataIntegrityViolationException e) {
            audit.record()
                    .custom(CURRICULUM_GRADE_SUBJECT_UPDATE_FAILED, RESOURCE_TYPE,
                            id.toString(), entity.getSubject().getName(),
                            ContentDetails.of(RESOURCE_TYPE, id.toString(),
                                    entity.getSubject().getName(), "UPDATE_FAILED"))
                    .by(userId, null, null, null)
                    .commit();
            throw new ConflictException(
                    "Sort order " + entity.getSortOrder() + " is already used within program grade "
                            + entity.getProgramGrade().getId(),
                    "PROGRAM_GRADE_SUBJECT_SORT_ORDER_CONFLICT");
        }
    }

    @Transactional
    public void delete(Long id, Long userId) {
        ProgramGradeSubject entity = findNotDeleted(id);
        programStructureEditPolicy.requireStructureEditable(entity.getProgramGrade().getProgram());

        if (topicRepository.existsByProgramGradeSubjectIdAndIsDeletedFalse(id)) {
            throw new ResourceHasActiveChildrenException(
                    "ProgramGradeSubject", "Topic",
                    "Cannot delete subject: it has topics with content. Delete the topics first.");
        }

        entity.markDeleted(userId);
        programGradeSubjectRepository.save(entity);

        audit.record()
                .custom(CURRICULUM_GRADE_SUBJECT_DELETED, RESOURCE_TYPE,
                        id.toString(), entity.getSubject().getName(),
                        ContentDetails.deleted(RESOURCE_TYPE, id.toString(), entity.getSubject().getName()))
                .by(userId, null, null, null)
                .commit();

        log.info("ProgramGradeSubject deleted: id={} programGradeId={} subjectId={} userId={}",
                id, entity.getProgramGrade().getId(), entity.getSubject().getId(), userId);
    }

    /**
     * Создаёт {@link ProgramGradeSubject}. Общая точка создания для структуры
     * программы ({@link ProgramStructureService}) и ресурсного CRUD.
     * <p>
     * Не выполняет аудит самого назначения — вызывающий слой аудитирует операцию.
     */
    ProgramGradeSubject createInternal(ProgramGrade grade, SubjectEntity subject,
                                       Integer sortOrder, Boolean isActive, Long userId) {
        int nextSortOrder = sortOrder != null
                ? sortOrder
                : programGradeSubjectRepository.maxSortOrderByProgramGradeId(grade.getId()) + 1;
        ProgramGradeSubject pgs = new ProgramGradeSubject(
                grade, subject, nextSortOrder, isActive != null ? isActive : true, userId);
        return programGradeSubjectRepository.save(pgs);
    }

    private ProgramGradeSubjectResponse toResponse(ProgramGradeSubject pgs) {
        return new ProgramGradeSubjectResponse(
                pgs.getId(),
                pgs.getProgramGrade().getId(),
                pgs.getProgramGrade().getProgram().getId(),
                pgs.getProgramGrade().getGradeLevel().getId(),
                pgs.getProgramGrade().getGradeLevel().getName(),
                pgs.getProgramGrade().getGradeLevel().getSortOrder(),
                pgs.getSubject().getId(),
                pgs.getSubject().getName(),
                pgs.getSortOrder(),
                pgs.getIsActive());
    }

    private ProgramGradeSubject findNotDeleted(Long id) {
        return programGradeSubjectRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("ProgramGradeSubject not found: " + id));
    }

    private ProgramGrade requireProgramGrade(Long id) {
        return programGradeRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("ProgramGrade not found: " + id));
    }

    private SubjectEntity requireSubject(Long id) {
        return subjectRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject not found: " + id));
    }
}
