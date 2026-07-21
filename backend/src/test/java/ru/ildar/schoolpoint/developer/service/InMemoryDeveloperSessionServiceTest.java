package ru.ildar.schoolpoint.developer.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.developer.config.DeveloperProperties;
import ru.ildar.schoolpoint.developer.model.DeveloperSession;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("InMemoryDeveloperSessionService")
class InMemoryDeveloperSessionServiceTest {

    private static final DeveloperProperties PROPS = new DeveloperProperties(true, Duration.ofMinutes(15));

    private InMemoryDeveloperSessionService service;

    @BeforeEach
    void setUp() {
        service = new InMemoryDeveloperSessionService(PROPS);
    }

    @Nested
    @DisplayName("when inactive")
    class WhenInactive {

        @Test
        @DisplayName("isActive returns false")
        void isActive_returnsFalse() {
            assertThat(service.isActive()).isFalse();
        }

        @Test
        @DisplayName("currentSession returns INACTIVE")
        void currentSession_returnsInactive() {
            var session = service.currentSession();
            assertThat(session).isSameAs(DeveloperSession.INACTIVE);
            assertThat(session.principalName()).isNull();
        }

        @Test
        @DisplayName("disable does nothing")
        void disable_doesNothing() {
            service.disable();
            assertThat(service.isActive()).isFalse();
        }
    }

    @Nested
    @DisplayName("when active")
    class WhenActive {

        @BeforeEach
        void setUp() {
            service.enable("admin");
        }

        @Test
        @DisplayName("isActive returns true")
        void isActive_returnsTrue() {
            assertThat(service.isActive()).isTrue();
        }

        @Test
        @DisplayName("currentSession returns active session with correct principal")
        void currentSession_returnsEnabled() {
            var session = service.currentSession();
            assertThat(session.isActive()).isTrue();
            assertThat(session.principalName()).isEqualTo("admin");
            assertThat(session.activatedAt()).isNotNull();
            assertThat(session.expiresAt()).isNotNull();
        }

        @Test
        @DisplayName("disable sets session INACTIVE")
        void disable_makesInactive() {
            service.disable();
            assertThat(service.isActive()).isFalse();
            assertThat(service.currentSession()).isSameAs(DeveloperSession.INACTIVE);
        }

        @Test
        @DisplayName("enable overwrites existing session")
        void enable_overwrites() {
            service.enable("other-admin");
            assertThat(service.isActive()).isTrue();
            assertThat(service.currentSession().principalName()).isEqualTo("other-admin");
        }
    }

    @Nested
    @DisplayName("expiration")
    class Expiration {

        @Test
        @DisplayName("isActive returns false after timeout elapses")
        void isActive_returnsFalseAfterTimeout() {
            var fastProps = new DeveloperProperties(true, Duration.ofMillis(10));
            service = new InMemoryDeveloperSessionService(fastProps);

            service.enable("admin");
            assertThat(service.isActive()).isTrue();
            sleep(50);
            assertThat(service.isActive()).isFalse();
        }

        @Test
        @DisplayName("currentSession returns INACTIVE after expiry")
        void currentSession_expiresLazy() {
            var fastProps = new DeveloperProperties(true, Duration.ofMillis(10));
            service = new InMemoryDeveloperSessionService(fastProps);

            service.enable("admin");
            sleep(50);

            assertThat(service.currentSession()).isSameAs(DeveloperSession.INACTIVE);
        }

        @Test
        @DisplayName("remainingTime returns zero for expired session")
        void remainingTime_zeroForExpired() {
            var fastProps = new DeveloperProperties(true, Duration.ofMillis(10));
            service = new InMemoryDeveloperSessionService(fastProps);

            service.enable("admin");
            sleep(50);
            assertThat(service.currentSession().remainingTime().getSeconds()).isZero();
        }
    }

    @Nested
    @DisplayName("principal name")
    class PrincipalName {

        @Test
        @DisplayName("session stores principal name")
        void storesPrincipalName() {
            service.enable("john.doe");
            assertThat(service.currentSession().principalName()).isEqualTo("john.doe");
        }

        @Test
        @DisplayName("disable clears principal name")
        void disable_clearsPrincipal() {
            service.enable("john.doe");
            service.disable();
            assertThat(service.currentSession().principalName()).isNull();
        }
    }

    private static void sleep(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
