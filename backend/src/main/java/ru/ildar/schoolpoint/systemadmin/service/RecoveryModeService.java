package ru.ildar.schoolpoint.systemadmin.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.systemadmin.model.SystemHealthStatus;

@Service
@RequiredArgsConstructor
public class RecoveryModeService {

    private final SystemHealthService systemHealthService;

    public boolean isRecoveryMode() {
        return systemHealthService.getStatus() == SystemHealthStatus.CRITICAL;
    }
}
