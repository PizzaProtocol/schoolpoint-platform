package ru.ildar.schoolpoint.systemadmin;

import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.systemadmin.model.SystemHealthStatus;
import ru.ildar.schoolpoint.systemadmin.service.SystemHealthService;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

class SystemHealthServiceTest {

    private final UserRepository userRepository = mock(UserRepository.class);
    private final SystemHealthService service = new SystemHealthService(userRepository);

    // ========== getHealth() ==========

    @Test
    void getHealth_healthy_when2Admins() {
        when(userRepository.countByRoleCodeAndStatus(any(), any())).thenReturn(2L);

        var response = service.getHealth();

        assertEquals(SystemHealthStatus.HEALTHY, response.status());
        assertEquals(2, response.activeSystemAdmins());
    }

    @Test
    void getHealth_healthy_when3Admins() {
        when(userRepository.countByRoleCodeAndStatus(any(), any())).thenReturn(3L);

        var response = service.getHealth();

        assertEquals(SystemHealthStatus.HEALTHY, response.status());
    }

    @Test
    void getHealth_warning_when1Admin() {
        when(userRepository.countByRoleCodeAndStatus(any(), any())).thenReturn(1L);

        var response = service.getHealth();

        assertEquals(SystemHealthStatus.WARNING, response.status());
        assertEquals(1, response.activeSystemAdmins());
    }

    @Test
    void getHealth_critical_when0Admins() {
        when(userRepository.countByRoleCodeAndStatus(any(), any())).thenReturn(0L);

        var response = service.getHealth();

        assertEquals(SystemHealthStatus.CRITICAL, response.status());
        assertEquals(0, response.activeSystemAdmins());
    }

    // ========== getStatus() ==========

    @Test
    void evaluate_critical_when0Admins() {
        when(userRepository.countByRoleCodeAndStatus(any(), any())).thenReturn(0L);

        assertEquals(SystemHealthStatus.CRITICAL, service.getStatus());
    }

    @Test
    void evaluate_warning_when1Admin() {
        when(userRepository.countByRoleCodeAndStatus(any(), any())).thenReturn(1L);

        assertEquals(SystemHealthStatus.WARNING, service.getStatus());
    }

    @Test
    void evaluate_healthy_when2Admins() {
        when(userRepository.countByRoleCodeAndStatus(any(), any())).thenReturn(2L);

        assertEquals(SystemHealthStatus.HEALTHY, service.getStatus());
    }

    @Test
    void evaluate_healthy_when3Admins() {
        when(userRepository.countByRoleCodeAndStatus(any(), any())).thenReturn(3L);

        assertEquals(SystemHealthStatus.HEALTHY, service.getStatus());
    }
}