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
public class ProgramCreateHandler extends AbstractApprovalRequestHandler {

    private final EducationProgramRepository programRepository;
    private final EducationSystemRepository educationSystemRepository;

    public ProgramCreateHandler(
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
        return ApprovalKey.of(ResourceTypes.PROGRAM, Operation.CREATE);
    }

    @Override
    public void validate(CreateApprovalRequest request) {
        validatePayload(request.getPayload());
    }

    @Override
    public void validatePayload(String payload) {
        ProgramPayload data = readPayloadRaw(payload, ProgramPayload.class, "validate");
        if (data.title() == null || data.title().isBlank()) {
            throw new BusinessException("Program title must not be blank");
        }
        if (data.educationSystemId() != null
                && !educationSystemRepository.existsById(data.educationSystemId())) {
            throw new NotFoundException("Education system not found: " + data.educationSystemId());
        }
    }

    @Override
    public ExecutionResult execute(ApprovalRequestEntity request, Long userId) {
        ProgramPayload payload = readPayload(request, ProgramPayload.class);

        EducationSystemEntity educationSystem = null;
        if (payload.educationSystemId() != null) {
            educationSystem = educationSystemRepository.findById(payload.educationSystemId())
                    .orElseThrow(() -> new NotFoundException("Education system not found: " + payload.educationSystemId()));
        }

        Program program = new Program(
                educationSystem,
                payload.title(),
                payload.code(),
                payload.description(),
                payload.goals(),
                userId
        );

        program = programRepository.save(program);

        log.info("PROGRAM_CREATED id={} title={} userId={}", program.getId(), program.getTitle(), userId);

        return ExecutionResult.success(program.getId());
    }
}
