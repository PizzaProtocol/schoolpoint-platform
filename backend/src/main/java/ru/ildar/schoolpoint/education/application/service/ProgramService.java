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
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.education.application.dto.ProgramCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ProgramResponse;
import ru.ildar.schoolpoint.education.application.dto.ProgramUpdateRequest;
import ru.ildar.schoolpoint.education.application.mapper.ProgramMapper;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProgramService {

    private static final String RESOURCE_TYPE = "PROGRAM";

    private final EducationProgramRepository programRepository;
    private final EducationSystemRepository educationSystemRepository;
    private final ProgramMapper programMapper;
    private final Audit audit;

    public Page<ProgramResponse> search(String search, Pageable pageable) {
        return programRepository.search(search, pageable)
                .map(programMapper::toResponse);
    }

    public Page<ProgramResponse> findByEducationSystem(Long educationSystemId, Pageable pageable) {
        return programRepository.findByEducationSystemIdAndIsDeletedFalse(educationSystemId, pageable)
                .map(programMapper::toResponse);
    }

    public ProgramResponse findById(Long id) {
        return programMapper.toResponse(getProgram(id));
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
        log.info("PROGRAM_CREATED id={} title={}", saved.getId(), saved.getTitle());

        audit.record()
            .custom(AuditEventType.PROGRAM_CREATED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.created(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return programMapper.toResponse(saved);
    }

    @Transactional
    public ProgramResponse update(Long id, ProgramUpdateRequest request, Long userId) {
        Program program = getProgram(id);

        if (request.getEducationSystemId() != null) {
            EducationSystemEntity educationSystem = educationSystemRepository.findById(request.getEducationSystemId())
                    .orElseThrow(() -> new NotFoundException("EducationSystem not found: " + request.getEducationSystemId()));
            program.changeEducationSystem(educationSystem, userId);
        }

        program.update(
            request.getTitle(),
            request.getDescription(),
            request.getGoals(),
            userId
        );

        Program saved = programRepository.save(program);
        log.info("PROGRAM_UPDATED id={}", saved.getId());

        audit.record()
            .custom(AuditEventType.PROGRAM_UPDATED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return programMapper.toResponse(saved);
    }

    @Transactional
    public void delete(Long id, Long userId) {
        Program program = getProgram(id);

        program.markDeleted(userId);
        programRepository.save(program);
        log.info("PROGRAM_DELETED id={}", id);

        audit.record()
            .custom(AuditEventType.PROGRAM_DELETED, RESOURCE_TYPE, String.valueOf(id), program.getTitle(),
                    ContentDetails.deleted(RESOURCE_TYPE, String.valueOf(id), program.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    @Transactional
    public ProgramResponse publish(Long id, Long userId) {
        Program program = getProgram(id);
        program.incrementVersion();
        program.publish(program.getCurrentVersion(), null, userId);
        Program saved = programRepository.save(program);
        log.info("PROGRAM_PUBLISHED id={} version={}", saved.getId(), saved.getPublishedVersion());

        audit.record()
            .custom(AuditEventType.PROGRAM_UPDATED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return programMapper.toResponse(saved);
    }

    @Transactional
    public ProgramResponse archive(Long id, Long userId) {
        Program program = getProgram(id);
        program.unpublish(userId);
        Program saved = programRepository.save(program);
        log.info("PROGRAM_ARCHIVED id={}", saved.getId());

        audit.record()
            .custom(AuditEventType.PROGRAM_ARCHIVED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return programMapper.toResponse(saved);
    }

    private Program getProgram(Long id) {
        return programRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Program not found: " + id));
    }
}
