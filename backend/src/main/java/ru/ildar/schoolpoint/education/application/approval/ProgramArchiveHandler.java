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
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;

@Slf4j
@Service
public class ProgramArchiveHandler extends AbstractApprovalRequestHandler {

    private final EducationProgramRepository programRepository;

    public ProgramArchiveHandler(
            ObjectMapper objectMapper,
            EducationProgramRepository programRepository
    ) {
        super(objectMapper);
        this.programRepository = programRepository;
    }

    @Override
    public ApprovalKey key() {
        return ApprovalKey.of(ResourceTypes.PROGRAM, Operation.ARCHIVE);
    }

    @Override
    public void validate(CreateApprovalRequest request) {
        if (request.getTargetResourceId() == null) {
            throw new BusinessException("targetResourceId is required for ARCHIVE operation");
        }
        if (!programRepository.existsById(request.getTargetResourceId())) {
            throw new NotFoundException("Program not found: " + request.getTargetResourceId());
        }
    }

    @Override
    public ExecutionResult execute(ApprovalRequestEntity request, Long userId) {
        Program program = programRepository.findByIdAndIsDeletedFalse(request.getTargetResourceId())
                .orElseThrow(() -> new NotFoundException("Program not found: " + request.getTargetResourceId()));

        if (program.isArchived()) {
            return ExecutionResult.success(program.getId(), "Program already archived");
        }

        program.archive(userId);
        programRepository.save(program);

        log.info("PROGRAM_ARCHIVED id={} userId={}", program.getId(), userId);

        return ExecutionResult.success(program.getId(), "Program archived");
    }
}
