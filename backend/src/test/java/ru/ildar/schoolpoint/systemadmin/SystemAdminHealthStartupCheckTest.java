package ru.ildar.schoolpoint.systemadmin;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import ru.ildar.schoolpoint.systemadmin.component.SystemAdminHealthStartupCheck;
import ru.ildar.schoolpoint.systemadmin.model.SystemHealthStatus;
import ru.ildar.schoolpoint.systemadmin.service.SystemHealthService;
import ru.ildar.schoolpoint.audit.dsl.Audit;

import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SystemAdminHealthStartupCheckTest {

    @Mock
    private SystemHealthService systemHealthService;

    @Mock
    private Audit audit;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    @InjectMocks
    private SystemAdminHealthStartupCheck startupCheck;

    @Test
    void onApplicationReady_whenCritical_logsErrorAndAudits() {
        when(systemHealthService.getStatus()).thenReturn(SystemHealthStatus.CRITICAL);

        startupCheck.onApplicationReady();

        verify(eventPublisher).publishEvent(any());
        verifyNoMoreInteractions(eventPublisher);
    }

    @Test
    void onApplicationReady_whenWarning_logsWarningAndAudits() {
        when(systemHealthService.getStatus()).thenReturn(SystemHealthStatus.WARNING);

        startupCheck.onApplicationReady();

        verify(eventPublisher).publishEvent(any());
        verifyNoMoreInteractions(eventPublisher);
    }

    @Test
    void onApplicationReady_whenHealthy_doesNotAudit() {
        when(systemHealthService.getStatus()).thenReturn(SystemHealthStatus.HEALTHY);

        startupCheck.onApplicationReady();

        verify(eventPublisher, never()).publishEvent(any());
        verifyNoMoreInteractions(eventPublisher);
    }
}