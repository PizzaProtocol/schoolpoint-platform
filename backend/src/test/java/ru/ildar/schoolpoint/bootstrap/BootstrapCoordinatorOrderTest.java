package ru.ildar.schoolpoint.bootstrap;

import org.junit.jupiter.api.Test;
import org.springframework.boot.DefaultApplicationArguments;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class BootstrapCoordinatorOrderTest {

    private final AdminBootstrapService adminBootstrapService = mock();
    private final BootstrapCoordinator coordinator = new BootstrapCoordinator(
            adminBootstrapService);

    @Test
    void coordinator_callsAdminBootstrap() {
        coordinator.run(new DefaultApplicationArguments());

        verify(adminBootstrapService).synchronize();
    }
}
