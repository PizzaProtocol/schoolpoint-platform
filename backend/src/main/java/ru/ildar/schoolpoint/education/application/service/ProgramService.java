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
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.DraftAlreadyExistsException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.mapper.GradeLevelMapper;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.education.application.dto.*;
import ru.ildar.schoolpoint.education.application.mapper.ProgramMapper;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.*;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
import ru.ildar.schoolpoint.education.domain.service.TopicTargetResolver;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProgramService {

    private static final String RESOURCE_TYPE = "PROGRAM";

    private final EducationProgramRepository programRepository;
    private final ProgramGradeRepository programGradeRepository;
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
    private final EducationTopicRepository topicRepository;
    private final EducationLessonRepository lessonRepository;
    private final EducationSystemRepository educationSystemRepository;
    private final GradeLevelRepository gradeLevelRepository;
    private final GradeLevelMapper gradeLevelMapper;
    private final SubjectRepository subjectRepository;
    private final UserRepository userRepository;
    private final ProgramMapper programMapper;
    private final ProgramStructureService programStructureService;
    private final ProgramDraftFactory programDraftFactory;
    private final Audit audit;
    private final ProgramValidationService programValidationService;

    public Page<ProgramResponse> search(String search, Pageable pageable, Long userId) {
        UserEntity user = resolveUser(userId);
        Page<Program> programs;
        if (search == null || search.isBlank()) {
            programs = programRepository.findByIsDeletedFalse(pageable);
        } else {
            programs = programRepository.search(search, pageable);
        }
        return toResponsePageWithCounts(programs, user);
    }

    public Page<ProgramResponse> findByEducationSystem(Long educationSystemId, Pageable pageable, Long userId) {
        UserEntity user = resolveUser(userId);
        Page<Program> programs =
                programRepository.findByEducationSystemIdAndIsDeletedFalse(educationSystemId, pageable);
        return toResponsePageWithCounts(programs, user);
    }

    public ProgramResponse findById(Long id, Long userId) {
        UserEntity user = resolveUser(userId);
        return toResponseWithCounts(getActiveProgram(id), user);
    }

    @Transactional
    public ProgramResponse create(ProgramCreateRequest request, Long userId) {
        if (request.getEducationSystemId() == null) {
            throw new ConflictException(
                    "Cannot create program without education system.",
                    "PROGRAM_EDUCATION_SYSTEM_REQUIRED"
            );
        }
        EducationSystemEntity educationSystem = educationSystemRepository.findById(request.getEducationSystemId())
                .orElseThrow(() -> new NotFoundException("EducationSystem not found: " + request.getEducationSystemId()));

        Program program = new Program(
            educationSystem,
            request.getTitle(),
            request.getCode(),
            request.getDescription(),
            request.getGoals(),
            userId
        );

        Program saved = programRepository.save(program);
        log.info("PROGRAM_CREATED id={} title={} userId={}", saved.getId(), saved.getTitle(), userId);

        audit.record()
            .custom(AuditEventType.PROGRAM_CREATED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.created(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return toResponseWithCounts(saved, resolveUser(userId));
    }

    @Transactional
    public ProgramResponse update(Long id, ProgramUpdateRequest request, Long userId) {
        Program program = getActiveProgram(id);

        if (request.getEducationSystemId() != null) {
            EducationSystemEntity educationSystem = educationSystemRepository.findById(request.getEducationSystemId())
                    .orElseThrow(() -> new NotFoundException("EducationSystem not found: " + request.getEducationSystemId()));
            try {
                program.changeEducationSystem(educationSystem, userId);
            } catch (IllegalStateException e) {
                throw new BusinessException(e.getMessage());
            }
        }

        try {
            program.update(
                request.getTitle(),
                request.getCode(),
                request.getDescription(),
                request.getGoals(),
                userId
            );
        } catch (IllegalStateException e) {
            throw new BusinessException(e.getMessage());
        }

        Program saved = programRepository.save(program);
        log.info("PROGRAM_UPDATED id={} userId={}", saved.getId(), userId);

        audit.record()
            .custom(AuditEventType.PROGRAM_UPDATED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return toResponseWithCounts(saved, resolveUser(userId));
    }

    @Transactional
    public void delete(Long id, Long userId) {
        Program program = getActiveProgram(id);

        programValidationService.validateDelete(program);
        program.markDeleted(userId);
        Program saved = programRepository.save(program);
        log.info("PROGRAM_DELETED id={} userId={}", saved.getId(), userId);

        audit.record()
            .custom(AuditEventType.PROGRAM_DELETED, RESOURCE_TYPE, String.valueOf(id), program.getTitle(),
                    ContentDetails.deleted(RESOURCE_TYPE, String.valueOf(id), program.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    @Transactional
    public ProgramResponse publish(Long id, Long userId) {
        Program program = getActiveProgram(id);

        validatePublishState(program);

        archivePreviouslyPublishedVersions(program, userId);

        program.publish(null, userId);
        Program saved = programRepository.save(program);
        log.info("PROGRAM_PUBLISHED id={} version={} userId={}", saved.getId(), saved.getPublishedVersion(), userId);

        audit.record()
            .custom(AuditEventType.PROGRAM_PUBLISHED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return toResponseWithCounts(saved, resolveUser(userId));
    }

    /**
     * Создание рабочей копии (Draft) программы (ADR-014, Copy-on-Write).
     * <p>
     * Разрешено только для <b>опубликованной</b> программы: именно публикация
     * делает программу ReadOnly для структуры, и дальнейшие изменения
     * выполняются в новом черновике ({@code copiedFromProgramId} → источник).
     *
     * @throws ConflictException с кодом {@code PROGRAM_NOT_PUBLISHED}, если источник не опубликован
     */
    @Transactional
    public ProgramResponse createDraft(Long id, Long userId) {
        Program source = getActiveProgram(id);

        if (!source.isPublished()) {
            throw new ConflictException(
                    "Cannot create a draft from program " + id + ": it is not published.",
                    "PROGRAM_NOT_PUBLISHED"
            );
        }

        Optional<Program> existingDraft = programRepository.findActiveDraftForRead(id);
        if (existingDraft.isPresent()) {
            throw new DraftAlreadyExistsException(
                    existingDraft.get().getId(),
                    "Рабочий черновик уже существует для программы " + id);
        }

        Program draft = programDraftFactory.createDraft(source, userId);
        log.info("PROGRAM_DRAFT_CREATED id={} copiedFrom={} userId={}", draft.getId(), id, userId);

        audit.record()
            .custom(AuditEventType.PROGRAM_CREATED, RESOURCE_TYPE, String.valueOf(draft.getId()), draft.getTitle(),
                    ContentDetails.created(RESOURCE_TYPE, String.valueOf(draft.getId()), draft.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return toResponseWithCounts(draft, resolveUser(userId));
    }

    @Transactional
    public ProgramResponse archive(Long id, Long userId) {
        Program program = findProgramIncludingDeleted(id);

        if (program.isDeleted()) {
            throw new BusinessException("Program " + id + " is already deleted");
        }
        if (program.isArchived()) {
            return toResponseWithCounts(program, resolveUser(userId));
        }

        if (programGradeSubjectRepository.existsByProgramIdAndIsDeletedFalse(id)) {
            throw new ResourceHasActiveChildrenException(
                    "Program", "ProgramGradeSubject",
                    "Cannot archive program: it has active program grade subject(s). Remove or delete them first.");
        }

        program.archive(userId);
        Program saved = programRepository.save(program);
        log.info("PROGRAM_ARCHIVED id={} title={} userId={}", saved.getId(), saved.getTitle(), userId);

        audit.record()
            .custom(AuditEventType.PROGRAM_ARCHIVED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.archived(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return toResponseWithCounts(saved, resolveUser(userId));
    }

    @Transactional
    public ProgramResponse restore(Long id, Long userId) {
        Program program = findProgramIncludingDeleted(id);

        if (!program.isDeleted() && !program.isArchived()) {
            return toResponseWithCounts(program, resolveUser(userId));
        }

        program.restore(userId);
        Program saved = programRepository.save(program);
        log.info("PROGRAM_RESTORED id={} title={} userId={}", saved.getId(), saved.getTitle(), userId);

        audit.record()
            .custom(AuditEventType.PROGRAM_RESTORED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.restored(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return toResponseWithCounts(saved, resolveUser(userId));
    }

    public List<ProgramGradeResponse> getGrades(Long programId) {
        getActiveProgram(programId);
        List<ProgramGrade> grades = programGradeRepository.findByProgramIdAndIsDeletedFalse(programId);
        return grades.stream()
                .map(pg -> new ProgramGradeResponse(
                        pg.getId(),
                        new ProgramSummaryResponse(
                                pg.getProgram().getId(),
                                pg.getProgram().getTitle(),
                                pg.getProgram().getCode()),
                        gradeLevelMapper.toResponse(pg.getGradeLevel())))
                .toList();
    }

    @Transactional
    public List<ProgramGradeResponse> updateGrades(Long programId, UpdateGradesRequest request, Long userId) {
        Program program = getActiveProgram(programId);

        List<Long> requestedGradeLevelIds = request.getGradeLevelIds() != null
                ? new ArrayList<>(new LinkedHashSet<>(request.getGradeLevelIds()))
                : List.of();

        for (Long gradeLevelId : requestedGradeLevelIds) {
            gradeLevelRepository.findById(gradeLevelId)
                    .orElseThrow(() -> new NotFoundException("GradeLevel not found: " + gradeLevelId));
        }

        List<ProgramGrade> existingGrades = programGradeRepository.findByProgramIdAndIsDeletedFalse(programId);
        Set<Long> existingGradeLevelIds = existingGrades.stream()
                .map(pg -> pg.getGradeLevel().getId())
                .collect(Collectors.toSet());

        List<ProgramGrade> gradesToRemove = existingGrades.stream()
                .filter(pg -> !requestedGradeLevelIds.contains(pg.getGradeLevel().getId()))
                .toList();

        for (ProgramGrade pg : gradesToRemove) {
            if (programGradeSubjectRepository.existsByProgramGradeIdAndIsDeletedFalse(pg.getId())) {
                throw new ResourceHasActiveChildrenException(
                        "ProgramGrade", "ProgramGradeSubject",
                        "Cannot remove grade: it has active subject assignment(s). Remove them first.");
            }
        }

        for (ProgramGrade pg : gradesToRemove) {
            pg.markDeleted(userId);
        }
        programGradeRepository.saveAll(gradesToRemove);

        List<ProgramGrade> gradesToAdd = new ArrayList<>();
        int nextSortOrder = programGradeRepository.maxSortOrderByProgramId(programId);
        for (Long gradeLevelId : requestedGradeLevelIds) {
            if (existingGradeLevelIds.contains(gradeLevelId)) {
                continue;
            }
            GradeLevelEntity gradeLevel = gradeLevelRepository.findById(gradeLevelId)
                    .orElseThrow(() -> new NotFoundException("GradeLevel not found: " + gradeLevelId));
            nextSortOrder++;
            gradesToAdd.add(new ProgramGrade(program, gradeLevel, nextSortOrder, userId));
        }
        programGradeRepository.saveAll(gradesToAdd);

        return getGrades(programId);
    }

    public List<ProgramGradeSubjectResponse> getSubjects(Long programId) {
        getActiveProgram(programId);
        List<ProgramGradeSubject> subjects = programGradeSubjectRepository.findByProgramIdOrdered(programId);
        return subjects.stream()
                .map(pgs -> new ProgramGradeSubjectResponse(
                        pgs.getId(),
                        pgs.getProgramGrade().getId(),
                        pgs.getProgramGrade().getProgram().getId(),
                        pgs.getProgramGrade().getGradeLevel().getId(),
                        pgs.getProgramGrade().getGradeLevel().getName(),
                        pgs.getProgramGrade().getGradeLevel().getSortOrder(),
                        pgs.getSubject().getId(),
                        pgs.getSubject().getName(),
                        pgs.getSortOrder(),
                        pgs.getIsActive()))
                .toList();
    }

    public ProgramGradeSubjectResponse getSubject(Long subjectId) {
        ProgramGradeSubject pgs = programGradeSubjectRepository.findByIdAndIsDeletedFalse(subjectId)
                .orElseThrow(() -> new NotFoundException("ProgramGradeSubject not found: " + subjectId));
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

    @Transactional
    public List<ProgramGradeSubjectResponse> addSubject(Long programId, AddSubjectRequest request, Long userId) {
        getActiveProgram(programId);
        subjectRepository.findById(request.getSubjectId())
                .orElseThrow(() -> new NotFoundException("Subject not found: " + request.getSubjectId()));

        if (request.getGradeLevelIds() != null) {
            for (Long gradeLevelId : request.getGradeLevelIds()) {
                programStructureService.addSubjectToGrade(programId, gradeLevelId, request.getSubjectId(), userId);
            }
        }

        return getSubjects(programId);
    }

    @Transactional
    public void deleteSubject(Long programId, Long subjectId, Long userId) {
        getActiveProgram(programId);
        ProgramGradeSubject pgs = programGradeSubjectRepository.findByIdAndIsDeletedFalse(subjectId)
                .orElseThrow(() -> new NotFoundException("ProgramGradeSubject not found: " + subjectId));

        if (topicRepository.existsByProgramGradeSubjectIdAndIsDeletedFalse(pgs.getId())) {
            throw new ResourceHasActiveChildrenException(
                    "ProgramGradeSubject", "Topic",
                    "Cannot delete subject: it has topics with content. Delete the topics first.");
        }

        pgs.markDeleted(userId);
        programGradeSubjectRepository.save(pgs);
    }

    public List<TopicResponse> getTopicsByProgramAndSubject(Long programId, Long subjectId) {
        getActiveProgram(programId);
        List<Topic> topics = topicRepository.findByProgramIdAndSubjectId(programId, subjectId);
        return topics.stream()
                .map(t -> {
                    TopicResponse response = new TopicResponse();
                    response.setId(t.getId());
                    response.setProgramGradeSubjectId(t.getProgramGradeSubject().getId());
                    response.setSubjectName(t.getProgramGradeSubject().getSubject().getName());
                    response.setCode(t.getCode());
                    response.setTitle(t.getTitle());
                    response.setDescription(t.getDescription());
                    response.setSortOrder(t.getSortOrder());
                    response.setEstimatedHours(t.getEstimatedHours());
                    response.setStatus(t.getStatus());
                    response.setVisibilityScope(t.getVisibilityScope());
                    response.setCurrentVersion(t.getCurrentVersion());
                    response.setPublishedVersion(t.getPublishedVersion());
                    response.setSnapshotId(t.getSnapshotId());
                    response.setCreatedAt(t.getCreatedAt());
                    response.setUpdatedAt(t.getUpdatedAt());
                    return response;
                })
                .toList();
    }

    private ProgramResponse toResponseWithCounts(Program program, UserEntity user) {
        ProgramResponse response = programMapper.toResponse(program);
        response.setGradeCount(programGradeRepository.countByProgramIdAndIsDeletedFalse(program.getId()));
        response.setSubjectCount(programGradeSubjectRepository.countByProgramId(program.getId()));

        List<Topic> topics = topicRepository.findByProgramId(program.getId());
        List<Long> topicIds = topics.stream().map(Topic::getId).toList();
        Map<Long, Long> lessonCounts = topicIds.isEmpty() ? Map.of() : toLessonCountMap(topicIds);
        applyLessonAggregates(response, topics, lessonCounts, user);

        return response;
    }

    private void applyLessonAggregates(ProgramResponse response, List<Topic> topics,
                                       Map<Long, Long> lessonCounts, UserEntity user) {
        int actual = 0;
        int planned = 0;
        for (Topic topic : topics) {
            actual += lessonCounts.getOrDefault(topic.getId(), 0L).intValue();
            planned += TopicTargetResolver.effectiveTarget(topic, user);
        }
        response.setLessonsActualTotal(actual);
        response.setLessonsPlannedTotal(planned);
    }

    private Map<Long, Integer> countGradesByProgramIds(List<Long> programIds) {
        return programGradeRepository.countByProgramIdInAndIsDeletedFalse(programIds).stream()
                .collect(Collectors.toMap(
                        row -> ((Number) row[0]).longValue(),
                        row -> ((Number) row[1]).intValue()
                ));
    }

    private Map<Long, Integer> countSubjectsByProgramIds(List<Long> programIds) {
        return programGradeSubjectRepository.countByProgramIdIn(programIds).stream()
                .collect(Collectors.toMap(
                        row -> ((Number) row[0]).longValue(),
                        row -> ((Number) row[1]).intValue()
                ));
    }

    private Map<Long, Long> toLessonCountMap(List<Long> topicIds) {
        return lessonRepository.countByTopicIdsGrouped(topicIds).stream()
                .collect(Collectors.toMap(
                        row -> ((Number) row[0]).longValue(),
                        row -> ((Number) row[1]).longValue(),
                        Long::sum
                ));
    }

    private Page<ProgramResponse> toResponsePageWithCounts(Page<Program> programs, UserEntity user) {
        List<Long> programIds = programs.getContent().stream()
                .map(Program::getId)
                .toList();

        Map<Long, Integer> gradeCounts = programIds.isEmpty()
                ? Map.of()
                : countGradesByProgramIds(programIds);
        Map<Long, Integer> subjectCounts = programIds.isEmpty()
                ? Map.of()
                : countSubjectsByProgramIds(programIds);

        Map<Long, List<Topic>> topicsByProgram = programIds.isEmpty()
                ? Map.of()
                : topicRepository.findByProgramIdIn(programIds).stream()
                        .collect(Collectors.groupingBy(
                                t -> t.getProgramGradeSubject().getProgramGrade().getProgram().getId(),
                                LinkedHashMap::new,
                                Collectors.toList()
                        ));

        List<Long> allTopicIds = topicsByProgram.values().stream()
                .flatMap(List::stream)
                .map(Topic::getId)
                .toList();

        Map<Long, Long> lessonCounts = allTopicIds.isEmpty()
                ? Map.of()
                : toLessonCountMap(allTopicIds);

        return programs.map(program -> {
            ProgramResponse response = programMapper.toResponse(program);
            response.setGradeCount(gradeCounts.getOrDefault(program.getId(), 0));
            response.setSubjectCount(subjectCounts.getOrDefault(program.getId(), 0));

            List<Topic> topics = topicsByProgram.getOrDefault(program.getId(), List.of());
            applyLessonAggregates(response, topics, lessonCounts, user);
            return response;
        });
    }

    /**
     * Резолвит пользователя из контекста запроса.
     * <p>
     * Если пользователь не найден (например, удалён или рассинхрон контекста),
     * возвращает fallback-сущность с {@code defaultLessonsPerTopic = DEFAULT_TARGET_LESSONS}
     * и пишет warn в лог. Исключение не бросается, чтобы не ломать чтение программы.
     */
    private UserEntity resolveUser(Long userId) {
        return userRepository.findById(userId)
                .orElseGet(() -> {
                    log.warn("User {} not found, falling back to defaultLessonsPerTopic={}",
                            userId, TopicTargetResolver.DEFAULT_TARGET_LESSONS);
                    UserEntity fallback = new UserEntity();
                    fallback.setDefaultLessonsPerTopic(TopicTargetResolver.DEFAULT_TARGET_LESSONS);
                    return fallback;
                });
    }

    private Program findProgramIncludingDeleted(Long id) {
        return programRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Program not found: " + id));
    }

    private Program getActiveProgram(Long id) {
        return programRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Program not found: " + id));
    }

    private void validatePublishState(Program program) {
        if (program.isArchived()) {
            throw new BusinessException("Cannot publish archived program: " + program.getId());
        }
    }

    /**
     * Публикация новой версии программы (Draft) автоматически архивирует
     * предыдущую опубликованную версию той же lineage (ADR-014).
     * <p>
     * Lineage строится по цепочке {@code copiedFromProgramId}: поднимаемся от
     * публикуемой программы к корню (оригиналу), затем архивируем каждую
     * опубликованную программу из этой цепочки, кроме самой публикуемой.
     */
    private void archivePreviouslyPublishedVersions(Program newPublished, Long userId) {
        List<Program> lineage = new ArrayList<>();
        Long currentId = newPublished.getCopiedFromProgramId();
        Set<Long> visited = new java.util.HashSet<>();
        while (currentId != null && visited.add(currentId)) {
            Program ancestor = programRepository.findById(currentId).orElse(null);
            if (ancestor == null) {
                break;
            }
            lineage.add(ancestor);
            currentId = ancestor.getCopiedFromProgramId();
        }

        for (Program previous : lineage) {
            if (previous.isDeleted() || previous.isArchived() || !previous.isPublished()) {
                continue;
            }
            previous.archive(userId);
            programRepository.save(previous);
            log.info("PROGRAM_PREVIOUS_VERSION_ARCHIVED id={} supersededBy={} userId={}",
                    previous.getId(), newPublished.getId(), userId);
        }
    }
}
