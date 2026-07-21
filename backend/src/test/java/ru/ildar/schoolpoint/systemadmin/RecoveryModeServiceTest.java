package ru.ildar.schoolpoint.systemadmin;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.systemadmin.service.RecoveryModeService;
import ru.ildar.schoolpoint.systemadmin.service.SystemHealthService;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RecoveryModeServiceTest {

    private final UserRepository userRepository = mock(UserRepository.class);
    private final SystemHealthService healthService = new SystemHealthService(userRepository);
    private final RecoveryModeService recoveryService = new RecoveryModeService(healthService);

    @Test
    void inactive_when1Admin() {
        when(userRepository.countByRoleCodeAndStatus(any(), any())).thenReturn(1L);
        assertFalse(recoveryService.isRecoveryMode());
    }

    @Test
    void inactive_when2Admins() {
        when(userRepository.countByRoleCodeAndStatus(any(), any())).thenReturn(2L);
        assertFalse(recoveryService.isRecoveryMode());
    }

    @Test
    void active_when0Admins() {
        when(userRepository.countByRoleCodeAndStatus(any(), any())).thenReturn(0L);
        assertTrue(recoveryService.isRecoveryMode());
    }
}
