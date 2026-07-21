package ru.ildar.schoolpoint.bootstrap;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * Orchestrates bootstrap phases in a single, well-defined order.
 *
 * <p>{@code BootstrapCoordinator} is the <strong>only</strong> {@link ApplicationRunner}
 * in the bootstrap module. All bootstrap logic lives in dedicated service classes
 * referenced below. The coordinator never contains business logic — it only
 * controls execution order. Adding a new bootstrap phase means adding a single
 * private method call here and implementing a new service.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class BootstrapCoordinator implements ApplicationRunner {

    private final AdminBootstrapService adminBootstrapService;

    @Override
    public void run(ApplicationArguments args) {
        log.info("Bootstrap coordinator started.");

        adminBootstrapService.synchronize();

        log.info("Bootstrap coordinator finished.");
    }
}
