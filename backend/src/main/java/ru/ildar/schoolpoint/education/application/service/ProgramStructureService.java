package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.education.application.dto.*;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Управление структурой образовательной программы: Программа → Класс → Предмет.
 * <p>
 * Пользователь работает только с бизнес-объектами (программа, классы, предметы).
 * Внутренние сущности {@link ProgramGrade} и {@link ProgramGradeSubject}
 * создаются системой автоматически.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProgramStructureService {

    private static final String PROGRAM_RESOURCE_TYPE = "PROGRAM";

    private final EducationProgramRepository programRepository;
    private final ProgramGradeRepository programGradeRepository;
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
    private final EducationTopicRepository topicRepository;
    private final EducationLessonRepository lessonRepository;
    private final GradeLevelRepository gradeLevelRepository;
    private final SubjectRepository subjectRepository;
    private final ProgramGradeSubjectCommandService programGradeSubjectCommandService;
    private final EditableStructureService editableStructureService;
    private final Audit audit;

    public ProgramStructureResponse getStructure(Long programId, Long userId) {
        Program source = getActiveProgram(programId);
        Program effective = editableStructureService.resolveProgram(source, userId);
        return buildStructure(effective);
    }

    private ProgramStructureResponse buildStructure(Program program) {
        Long effectiveProgramId = program.getId();

        List<ProgramGrade> grades = programGradeRepository.findByProgramIdAndIsDeletedFalseOrderBySortOrderAsc(effectiveProgramId);
        List<ProgramGradeSubject> subjects = programGradeSubjectRepository.findByProgramIdOrdered(effectiveProgramId);

        Map<Long, List<ProgramGradeSubject>> subjectsByGrade = new LinkedHashMap<>();
        for (ProgramGradeSubject pgs : subjects) {
            subjectsByGrade
                    .computeIfAbsent(pgs.getProgramGrade().getId(), k -> new ArrayList<>())
                    .add(pgs);
        }

        List<ProgramGradeStructureResponse> gradeResponses = grades.stream()
                .map(pg -> new ProgramGradeStructureResponse(
                        pg.getId(),
                        pg.getGradeLevel().getId(),
                        pg.getGradeLevel().getName(),
                        pg.getGradeLevel().getLevel(),
                        subjectsByGrade.getOrDefault(pg.getId(), List.of()).stream()
                                .map(this::toSubjectResponse)
                                .toList()))
                .toList();

        EducationSystemEntity es = program.getEducationSystem();
        return new ProgramStructureResponse(
                program.getId(),
                program.getTitle(),
                es.getId(),
                es.getName(),
                gradeResponses);
    }

    @Transactional
    public ProgramStructureResponse addGrade(Long programId, Long gradeLevelId, Long userId) {
        Program source = getActiveProgramForUpdate(programId);
        Program effective = editableStructureService.resolveProgram(source, userId);
        Long effectiveProgramId = effective.getId();
        GradeLevelEntity gradeLevel = requireGradeLevel(gradeLevelId);

        boolean alreadyAssigned = programGradeRepository
                .findByProgramIdAndGradeLevelIdAndIsDeletedFalse(effectiveProgramId, gradeLevelId)
                .isPresent();
        if (alreadyAssigned) {
            throw new ConflictException(
                    "Grade level '" + gradeLevel.getName() + "' is already assigned to program " + programId,
                    "GRADE_ALREADY_ASSIGNED");
        }

        int nextSortOrder = programGradeRepository.maxSortOrderByProgramId(effectiveProgramId) + 1;
        ProgramGrade grade = new ProgramGrade(effective, gradeLevel, nextSortOrder, userId);
        programGradeRepository.save(grade);
        log.info("PROGRAM_GRADE_CREATED programId={} effectiveProgramId={} gradeLevelId={} sortOrder={} userId={}",
                programId, effectiveProgramId, gradeLevelId, nextSortOrder, userId);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_CREATED, PROGRAM_RESOURCE_TYPE, String.valueOf(programId),
                    source.getTitle(),
                    ContentDetails.created("ProgramGrade", String.valueOf(grade.getId()), gradeLevel.getName()))
            .by(userId, null, null, null)
            .commit();

        return buildStructure(effective);
    }

    @Transactional
    public ProgramStructureResponse deleteGrade(Long programId, Long programGradeId, Long userId) {
        Program source = getActiveProgram(programId);
        Program effective = editableStructureService.resolveProgram(source, userId);
        Long effectiveProgramId = effective.getId();
        ProgramGrade grade = programGradeRepository.findById(programGradeId)
                .orElseThrow(() -> new NotFoundException("ProgramGrade not found: " + programGradeId));
        if (!grade.getProgram().getId().equals(effectiveProgramId)) {
            throw new NotFoundException("ProgramGrade not found: " + programGradeId);
        }
        if (grade.isDeleted()) {
            throw new NotFoundException("ProgramGrade not found: " + programGradeId);
        }

        if (programGradeSubjectRepository.existsByProgramGradeIdAndIsDeletedFalse(programGradeId)) {
            throw new ResourceHasActiveChildrenException(
                    "ProgramGrade", "ProgramGradeSubject",
                    "Cannot remove grade: it has active subject assignment(s). Remove them first.");
        }

        if (topicRepository.existsByProgramGradeIdAndIsDeletedFalse(programGradeId)) {
            throw new ResourceHasActiveChildrenException(
                    "ProgramGrade", "Topic",
                    "Cannot remove grade: it has topics. Delete the topics first.");
        }

        if (lessonRepository.existsByProgramGradeIdAndIsDeletedFalse(programGradeId)) {
            throw new ResourceHasActiveChildrenException(
                    "ProgramGrade", "Lesson",
                    "Cannot remove grade: it has lessons. Delete the lessons first.");
        }

        grade.markDeleted(userId);
        programGradeRepository.save(grade);
        log.info("PROGRAM_GRADE_DELETED programId={} effectiveProgramId={} programGradeId={} userId={}",
                programId, effectiveProgramId, programGradeId, userId);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_DELETED, PROGRAM_RESOURCE_TYPE, String.valueOf(programId),
                    source.getTitle(),
                    ContentDetails.deleted("ProgramGrade", String.valueOf(programGradeId), grade.getGradeLevel().getName()))
            .by(userId, null, null, null)
            .commit();

        return buildStructure(effective);
    }

    @Transactional
    public ProgramStructureResponse addSubjectToGrade(Long programId, Long gradeLevelId, Long subjectId, Long userId) {
        Program source = getActiveProgram(programId);
        Program effective = editableStructureService.resolveProgram(source, userId);
        Long effectiveProgramId = effective.getId();
        ProgramGrade grade = requireProgramGrade(effectiveProgramId, gradeLevelId);
        SubjectEntity subject = requireSubject(subjectId);

        boolean exists = programGradeSubjectRepository
                .existsByProgramIdAndSubjectIdAndGradeLevelIdAndIsDeletedFalse(effectiveProgramId, subjectId, gradeLevelId);
        if (exists) {
            throw new ConflictException(
                    "Subject '" + subject.getName() + "' is already assigned to grade level " + gradeLevelId
                            + " in program " + programId,
                    "PROGRAM_GRADE_SUBJECT_DUPLICATE");
        }

        createProgramGradeSubject(grade, subject, userId);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_CREATED, PROGRAM_RESOURCE_TYPE, String.valueOf(programId),
                    source.getTitle(),
                    ContentDetails.created("ProgramGradeSubject", subject.getName(), subject.getName()))
            .by(userId, null, null, null)
            .commit();

        return buildStructure(effective);
    }

    @Transactional
    public ProgramStructureResponse removeSubjectFromGrade(Long programId, Long gradeLevelId, Long subjectId, Long userId) {
        Program source = getActiveProgram(programId);
        Program effective = editableStructureService.resolveProgram(source, userId);
        Long effectiveProgramId = effective.getId();
        ProgramGrade grade = requireProgramGrade(effectiveProgramId, gradeLevelId);
        requireSubject(subjectId);

        ProgramGradeSubject pgs = programGradeSubjectRepository
                .findByProgramIdAndGradeLevelIdAndSubjectId(effectiveProgramId, gradeLevelId, subjectId)
                .orElseThrow(() -> new NotFoundException(
                        "Subject " + subjectId + " is not assigned to grade level " + gradeLevelId
                                + " in program " + programId));

        if (topicRepository.existsByProgramGradeSubjectIdAndIsDeletedFalse(pgs.getId())) {
            throw new ResourceHasActiveChildrenException(
                    "ProgramGradeSubject", "Topic",
                    "Cannot remove subject: it has topics. Delete the topics first.");
        }

        pgs.markDeleted(userId);
        programGradeSubjectRepository.save(pgs);
        log.info("PROGRAM_GRADE_SUBJECT_DELETED programId={} effectiveProgramId={} programGradeId={} subjectId={} userId={}",
                programId, effectiveProgramId, grade.getId(), subjectId, userId);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_DELETED, PROGRAM_RESOURCE_TYPE, String.valueOf(programId),
                    source.getTitle(),
                    ContentDetails.deleted("ProgramGradeSubject", String.valueOf(pgs.getId()),
                            pgs.getSubject().getName()))
            .by(userId, null, null, null)
            .commit();

        return buildStructure(effective);
    }

    /**
     * Массовое создание структуры: все сочетания {@code класс × предмет}.
     * <p>
     * Идемпотентно: существующие сочетания пропускаются.
     */
    @Transactional
    public GenerateStructureResponse generateStructure(Long programId, GenerateStructureRequest request, Long userId) {
        Program source = getActiveProgramForUpdate(programId);
        Program effective = editableStructureService.resolveProgram(source, userId);
        Long effectiveProgramId = effective.getId();

        List<Long> gradeLevelIds = request.getGradeLevelIds().stream().distinct().toList();
        List<Long> subjectIds = request.getSubjectIds().stream().distinct().toList();

        Map<Long, GradeLevelEntity> gradeLevels = new LinkedHashMap<>();
        for (Long gradeLevelId : gradeLevelIds) {
            gradeLevels.put(gradeLevelId, requireGradeLevel(gradeLevelId));
        }
        Map<Long, SubjectEntity> subjects = new LinkedHashMap<>();
        for (Long subjectId : subjectIds) {
            subjects.put(subjectId, requireSubject(subjectId));
        }

        Map<Long, ProgramGrade> gradesByLevel = new LinkedHashMap<>();
        for (ProgramGrade pg : programGradeRepository.findByProgramIdAndIsDeletedFalse(effectiveProgramId)) {
            gradesByLevel.put(pg.getGradeLevel().getId(), pg);
        }

        int nextSortOrder = programGradeRepository.maxSortOrderByProgramId(effectiveProgramId);
        for (Long gradeLevelId : gradeLevelIds) {
            if (!gradesByLevel.containsKey(gradeLevelId)) {
                nextSortOrder++;
                ProgramGrade grade = new ProgramGrade(effective, gradeLevels.get(gradeLevelId), nextSortOrder, userId);
                grade = programGradeRepository.save(grade);
                gradesByLevel.put(gradeLevelId, grade);
            }
        }

        int createdGradeSubjects = 0;
        int skippedExisting = 0;

        for (Long gradeLevelId : gradeLevelIds) {
            ProgramGrade grade = gradesByLevel.get(gradeLevelId);
            for (Long subjectId : subjectIds) {
                boolean exists = programGradeSubjectRepository
                        .existsByProgramIdAndSubjectIdAndGradeLevelIdAndIsDeletedFalse(effectiveProgramId, subjectId, gradeLevelId);
                if (exists) {
                    skippedExisting++;
                    continue;
                }
                createProgramGradeSubject(grade, subjects.get(subjectId), userId);
                createdGradeSubjects++;
            }
        }

        log.info("PROGRAM_STRUCTURE_GENERATED programId={} effectiveProgramId={} grades={} subjects={} created={} skipped={} userId={}",
                programId, effectiveProgramId, gradeLevelIds.size(), subjectIds.size(), createdGradeSubjects, skippedExisting, userId);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_CREATED, PROGRAM_RESOURCE_TYPE, String.valueOf(programId),
                    source.getTitle(),
                    ContentDetails.created("ProgramStructure", String.valueOf(programId),
                            createdGradeSubjects + " grade-subject pair(s)"))
            .by(userId, null, null, null)
            .commit();

        return new GenerateStructureResponse(createdGradeSubjects, 0, skippedExisting);
    }

    @Transactional
    public void reorderSubjects(Long programId, Long gradeLevelId, ReorderRequest request, Long userId) {
        Program source = getActiveProgram(programId);
        Program effective = editableStructureService.resolveProgram(source, userId);
        Long effectiveProgramId = effective.getId();
        ProgramGrade grade = requireProgramGrade(effectiveProgramId, gradeLevelId);

        List<ProgramGradeSubject> subjects = programGradeSubjectRepository
                .findByProgramGradeIdAndIsDeletedFalseOrderBySortOrderAsc(grade.getId());
        ReorderSupport.apply(subjects, ProgramGradeSubject::getId, ProgramGradeSubject::getSortOrder,
                (pgs, order) -> pgs.applySortOrder(order, userId), request);
        programGradeSubjectRepository.saveAll(subjects);

        log.info("PROGRAM_GRADE_SUBJECTS_REORDERED programId={} effectiveProgramId={} programGradeId={} count={} userId={}",
                programId, effectiveProgramId, grade.getId(), subjects.size(), userId);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_UPDATED, PROGRAM_RESOURCE_TYPE, String.valueOf(programId),
                    source.getTitle(),
                    ContentDetails.reordered("ProgramGradeSubject", subjects.size()))
            .by(userId, null, null, null)
            .commit();
    }

    @Transactional
    public ProgramStructureResponse reorderGrades(Long programId, ReorderRequest request, Long userId) {
        Program source = getActiveProgram(programId);
        Program effective = editableStructureService.resolveProgram(source, userId);
        Long effectiveProgramId = effective.getId();

        List<ProgramGrade> grades = programGradeRepository.findByProgramIdAndIsDeletedFalseOrderBySortOrderAsc(effectiveProgramId);

        ReorderSupport.apply(grades, ProgramGrade::getId, ProgramGrade::getSortOrder,
                (pg, order) -> pg.applySortOrder(order, userId), request);
        programGradeRepository.saveAll(grades);

        log.info("PROGRAM_GRADES_REORDERED programId={} effectiveProgramId={} count={} userId={}",
                programId, effectiveProgramId, grades.size(), userId);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_UPDATED, PROGRAM_RESOURCE_TYPE, String.valueOf(programId),
                    source.getTitle(),
                    ContentDetails.reordered("ProgramGrade", grades.size()))
            .by(userId, null, null, null)
            .commit();

        return buildStructure(effective);
    }

    @Transactional
    public CopySubjectsResponse copySubjectsToGrades(Long programId, CopySubjectsRequest request, Long userId) {
        Program source = getActiveProgram(programId);
        Program effective = editableStructureService.resolveProgram(source, userId);
        Long effectiveProgramId = effective.getId();
        ProgramGrade sourceGrade = requireProgramGrade(effectiveProgramId, request.getSourceGradeLevelId());

        List<ProgramGradeSubject> sourceSubjects = programGradeSubjectRepository
                .findByProgramGradeIdAndIsDeletedFalseOrderBySortOrderAsc(sourceGrade.getId());
        if (sourceSubjects.isEmpty()) {
            throw new BusinessException("Source grade has no subjects to copy");
        }

        Set<Long> targetGradeLevelIds = request.getTargetGradeLevelIds().stream()
                .filter(id -> !id.equals(request.getSourceGradeLevelId()))
                .collect(Collectors.toSet());
        if (targetGradeLevelIds.isEmpty()) {
            throw new BusinessException("No valid target grades to copy subjects to");
        }

        Map<Long, ProgramGrade> targetGrades = new LinkedHashMap<>();
        List<Long> targetProgramGradeIds = new ArrayList<>();
        for (Long gradeLevelId : targetGradeLevelIds) {
            ProgramGrade grade = requireProgramGrade(effectiveProgramId, gradeLevelId);
            targetGrades.put(gradeLevelId, grade);
            targetProgramGradeIds.add(grade.getId());
        }

        Set<Long> existingPairs = new java.util.HashSet<>();
        for (Object[] row : programGradeSubjectRepository.findExistingSubjectIdsByProgramGradeIds(targetProgramGradeIds)) {
            long pgId = (Long) row[0];
            long subjId = (Long) row[1];
            existingPairs.add(pgId * 1_000_000_000L + subjId);
        }

        Map<Long, Integer> sortOrderByGrade = new LinkedHashMap<>();
        for (Long pgId : targetProgramGradeIds) {
            sortOrderByGrade.put(pgId, programGradeSubjectRepository.maxSortOrderByProgramGradeId(pgId));
        }

        int copiedCount = 0;
        int skippedDuplicateCount = 0;

        for (ProgramGradeSubject sourcePgs : sourceSubjects) {
            SubjectEntity subject = sourcePgs.getSubject();
            for (ProgramGrade targetGrade : targetGrades.values()) {
                long pairKey = targetGrade.getId() * 1_000_000_000L + subject.getId();
                if (existingPairs.contains(pairKey)) {
                    skippedDuplicateCount++;
                    continue;
                }
                int sortOrder = sortOrderByGrade.get(targetGrade.getId()) + 1;
                sortOrderByGrade.put(targetGrade.getId(), sortOrder);
                createProgramGradeSubject(targetGrade, subject, userId);
                copiedCount++;
            }
        }

        log.info("PROGRAM_GRADE_SUBJECTS_COPIED programId={} effectiveProgramId={} sourceGradeId={} targetCount={} copied={} skipped={} userId={}",
                programId, effectiveProgramId, sourceGrade.getId(), targetGrades.size(), copiedCount, skippedDuplicateCount, userId);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_SUBJECT_CREATED, PROGRAM_RESOURCE_TYPE, String.valueOf(programId),
                    source.getTitle(),
                    ContentDetails.created("ProgramGradeSubject", copiedCount + " subject(s) copied",
                            "From grade " + sourceGrade.getGradeLevel().getName()))
            .by(userId, null, null, null)
            .commit();

        return new CopySubjectsResponse(copiedCount, skippedDuplicateCount);
    }

    /**
     * Создаёт {@link ProgramGradeSubject} — пользователь никогда не работает
     * с этой сущностью напрямую.
     * <p>
     * Делегируется {@link ProgramGradeSubjectCommandService} — единой точке
     * создания назначения «класс × предмет».
     */
    private ProgramGradeSubject createProgramGradeSubject(ProgramGrade grade, SubjectEntity subject, Long userId) {
        return programGradeSubjectCommandService.createInternal(grade, subject, null, true, userId);
    }

    private ProgramGradeSubjectResponse toSubjectResponse(ProgramGradeSubject pgs) {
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
                pgs.getIsActive(),
                0,
                0);
    }

    private Program getActiveProgram(Long id) {
        return programRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Program not found: " + id));
    }

    /**
     * Блокирующее чтение активной программы: гарантирует, что вычисление
     * следующего sortOrder не приведёт к дубликатам при параллельном добавлении классов.
     */
    private Program getActiveProgramForUpdate(Long id) {
        return programRepository.findByIdForUpdate(id)
                .filter(p -> !p.isDeleted())
                .orElseThrow(() -> new NotFoundException("Program not found: " + id));
    }

    private GradeLevelEntity requireGradeLevel(Long id) {
        return gradeLevelRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("GradeLevel not found: " + id));
    }

    private SubjectEntity requireSubject(Long id) {
        return subjectRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject not found: " + id));
    }

    private ProgramGrade requireProgramGrade(Long programId, Long gradeLevelId) {
        return programGradeRepository.findByProgramIdAndGradeLevelIdAndIsDeletedFalse(programId, gradeLevelId)
                .orElseThrow(() -> new BusinessException(
                        "Grade level " + gradeLevelId + " is not assigned to program " + programId));
    }
}
