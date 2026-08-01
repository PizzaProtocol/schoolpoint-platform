package ru.ildar.schoolpoint.education.application.approval;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.approval.dto.CreateApprovalRequest;
import ru.ildar.schoolpoint.approval.entity.ApprovalRequestEntity;
import ru.ildar.schoolpoint.approval.enums.Operation;
import ru.ildar.schoolpoint.approval.model.ApprovalKey;
import ru.ildar.schoolpoint.approval.model.ResourceTypes;
import ru.ildar.schoolpoint.approval.strategy.AbstractApprovalRequestHandler;
import ru.ildar.schoolpoint.approval.strategy.ExecutionResult;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;

@Slf4j
@Service
public class ProgramUpdateHandler extends AbstractApprovalRequestHandler {

    private final EducationProgramRepository programRepository;
    private final EducationSystemRepository educationSystemRepository;

    public ProgramUpdateHandler(
            ObjectMapper objectMapper,
            EducationProgramRepository programRepository,
            EducationSystemRepository educationSystemRepository
    ) {
        super(objectMapper);
        this.programRepository = programRepository;
        this.educationSystemRepository = educationSystemRepository;
    }

    @Override
    public ApprovalKey key() {
        return ApprovalKey.of(ResourceTypes.PROGRAM, Operation.UPDATE);
    }

    @Override
    public void validate(CreateApprovalRequest request) {
        if (request.getTargetResourceId() == null) {
            throw new BusinessException("targetResourceId is required for UPDATE operation");
        }
        validatePayload(request.getPayload());
    }

    @Override
    public void validatePayload(String payload) {
        ProgramPayload data = readPayloadRaw(payload, ProgramPayload.class, "validate");
        if (data.title() != null && data.title().isBlank()) {
            throw new BusinessException("Program title must not be blank");
        }
        if (data.educationSystemId() != null
                && !educationSystemRepository.existsById(data.educationSystemId())) {
            throw new NotFoundException("Education system not found: " + data.educationSystemId());
        }
    }

    @Override
    public ExecutionResult execute(ApprovalRequestEntity request, Long userId) {
        Program program = programRepository.findByIdAndIsDeletedFalse(request.getTargetResourceId())
                .orElseThrow(() -> new NotFoundException("Program not found: " + request.getTargetResourceId()));

        if (program.isArchived()) {
            throw new BusinessException("Cannot update archived program");
        }

        ProgramPayload payload = readPayload(request, ProgramPayload.class);

        if (payload.educationSystemId() != null) {
            EducationSystemEntity educationSystem = educationSystemRepository.findById(payload.educationSystemId())
                    .orElseThrow(() -> new NotFoundException("Education system not found: " + payload.educationSystemId()));
            try {
                program.changeEducationSystem(educationSystem, userId);
            } catch (IllegalStateException e) {
                throw new BusinessException(e.getMessage());
            }
        }

        try {
            program.update(
                    payload.title() != null ? payload.title() : program.getTitle(),
                    payload.code() != null ? payload.code() : program.getCode(),
                    payload.description() != null ? payload.description() : program.getDescription(),
                    payload.goals() != null ? payload.goals() : program.getGoals(),
                    userId
            );
        } catch (IllegalStateException e) {
            throw new BusinessException(e.getMessage());
        }

        programRepository.save(program);

        log.info("PROGRAM_UPDATED id={} userId={}", program.getId(), userId);

        return ExecutionResult.success(program.getId(), "Program updated");
    }
}
