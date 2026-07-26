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
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.education.application.dto.ProgramCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ProgramResponse;
import ru.ildar.schoolpoint.education.application.dto.ProgramUpdateRequest;
import ru.ildar.schoolpoint.education.application.mapper.ProgramMapper;
import ru.ildar.schoolpoint.education.domain.model.CurriculumStatus;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationCurriculumRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationGradeSubjectRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProgramService {

    private static final String RESOURCE_TYPE = "PROGRAM";

    private final EducationProgramRepository programRepository;
    private final EducationGradeSubjectRepository gradeSubjectRepository;
    private final EducationCurriculumRepository curriculumRepository;
    private final EducationSystemRepository educationSystemRepository;
    private final ProgramMapper programMapper;
    private final Audit audit;

    public Page<ProgramResponse> search(String search, Pageable pageable) {
        if (search == null || search.isBlank()) {
            return programRepository.findByIsDeletedFalse(pageable)
                    .map(programMapper::toResponse);
        }
        return programRepository.search(search, pageable)
                .map(programMapper::toResponse);
    }

    public Page<ProgramResponse> findByEducationSystem(Long educationSystemId, Pageable pageable) {
        return programRepository.findByEducationSystemIdAndIsDeletedFalse(educationSystemId, pageable)
                .map(programMapper::toResponse);
    }

    public ProgramResponse findById(Long id) {
        return programMapper.toResponse(getActiveProgram(id));
    }

    @Transactional
    public ProgramResponse create(ProgramCreateRequest request, Long userId) {
        EducationSystemEntity educationSystem = null;
        if (request.getEducationSystemId() != null) {
            educationSystem = educationSystemRepository.findById(request.getEducationSystemId())
                    .orElseThrow(() -> new NotFoundException("EducationSystem not found: " + request.getEducationSystemId()));
        }

        Program program = new Program(
            educationSystem,
            request.getTitle(),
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

        return programMapper.toResponse(saved);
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

        return programMapper.toResponse(saved);
    }

    /**
     * Удаление Program.
     * <p>
     * Разрешено для Program в любом не-удалённом состоянии, включая archived.
     * Архивация запрещает публикацию, но не блокирует удаление.
     * Метод getActiveProgram(id) исключает уже удалённые (isDeleted=true).
     */
    @Transactional
    public void delete(Long id, Long userId) {
        Program program = getActiveProgram(id);

        program.markDeleted(userId);
        programRepository.save(program);
        log.info("PROGRAM_DELETED id={} userId={}", id, userId);

        audit.record()
            .custom(AuditEventType.PROGRAM_DELETED, RESOURCE_TYPE, String.valueOf(id), program.getTitle(),
                    ContentDetails.deleted(RESOURCE_TYPE, String.valueOf(id), program.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    @Transactional
    public ProgramResponse publish(Long id, Long userId) {
        Program program = getActiveProgram(id);

        try {
            program.publish(null, userId);
        } catch (IllegalStateException e) {
            throw new BusinessException(e.getMessage());
        }
        Program saved = programRepository.save(program);
        log.info("PROGRAM_PUBLISHED id={} version={} userId={}", saved.getId(), saved.getPublishedVersion(), userId);

        audit.record()
            .custom(AuditEventType.PROGRAM_PUBLISHED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return programMapper.toResponse(saved);
    }

    @Transactional
    public ProgramResponse archive(Long id, Long userId) {
        Program program = findProgramIncludingDeleted(id);

        if (program.isDeleted()) {
            throw new BusinessException("Program " + id + " is already deleted");
        }
        if (program.isArchived()) {
            return programMapper.toResponse(program);
        }

        boolean hasActiveGradeSubjects = gradeSubjectRepository.existsByProgramIdAndIsDeletedFalse(id);
        if (hasActiveGradeSubjects) {
            throw new ConflictException(
                    "Cannot archive: program has active grade subject(s). Remove or delete them first.",
                    "PROGRAM_HAS_ACTIVE_GRADE_SUBJECTS"
            );
        }

        long publishedCurriculumCount = curriculumRepository.countByProgramIdAndStatus(id, CurriculumStatus.PUBLISHED);
        if (publishedCurriculumCount > 0) {
            throw new ConflictException(
                    "Cannot archive: program has " + publishedCurriculumCount + " published curriculum(-a). Archive or delete them first.",
                    "PROGRAM_HAS_PUBLISHED_CURRICULA"
            );
        }

        program.archive(userId);
        Program saved = programRepository.save(program);
        log.info("PROGRAM_ARCHIVED id={} title={} userId={}", saved.getId(), saved.getTitle(), userId);

        audit.record()
            .custom(AuditEventType.PROGRAM_ARCHIVED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.archived(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return programMapper.toResponse(saved);
    }

    @Transactional
    public ProgramResponse restore(Long id, Long userId) {
        Program program = findProgramIncludingDeleted(id);

        if (!program.isDeleted() && !program.isArchived()) {
            return programMapper.toResponse(program);
        }

        program.restore(userId);
        Program saved = programRepository.save(program);
        log.info("PROGRAM_RESTORED id={} title={} userId={}", saved.getId(), saved.getTitle(), userId);

        audit.record()
            .custom(AuditEventType.PROGRAM_RESTORED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.restored(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return programMapper.toResponse(saved);
    }

    private Program findProgramIncludingDeleted(Long id) {
        return programRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Program not found: " + id));
    }

    private Program getActiveProgram(Long id) {
        return programRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Program not found: " + id));
    }
}
