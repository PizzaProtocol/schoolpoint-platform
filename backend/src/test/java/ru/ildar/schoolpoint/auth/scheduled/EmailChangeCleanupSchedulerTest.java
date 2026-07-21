package ru.ildar.schoolpoint.auth.scheduled;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import io.micrometer.core.instrument.MeterRegistry;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.auth.entity.EmailChangeRequestEntity;
import ru.ildar.schoolpoint.auth.entity.EmailChangeStatus;
import ru.ildar.schoolpoint.auth.repository.EmailChangeRequestRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EmailChangeCleanupSchedulerTest {

    @Mock
    private EmailChangeRequestRepository emailChangeRequestRepository;

    @Mock
    private MeterRegistry meterRegistry;

    private Clock clock;
    private EmailChangeCleanupScheduler scheduler;

    @BeforeEach
    void setUp() {
        clock = Clock.fixed(Instant.parse("2024-01-01T00:00:00Z"), ZoneOffset.UTC);
        scheduler = new EmailChangeCleanupScheduler(emailChangeRequestRepository, clock, meterRegistry);
    }

    @Test
    void cleanupOldRequests_deletesOldConfirmedRequests() {
        Instant cutoffDate = clock.instant().minus(90, ChronoUnit.DAYS);
        List<EmailChangeStatus> statuses = List.of(
                EmailChangeStatus.CONFIRMED,
                EmailChangeStatus.CANCELLED,
                EmailChangeStatus.EXPIRED
        );

        when(emailChangeRequestRepository.deleteOldRequests(statuses, cutoffDate)).thenReturn(5);

        scheduler.cleanupOldRequests();

        verify(emailChangeRequestRepository).deleteOldRequests(statuses, cutoffDate);
    }

    @Test
    void cleanupOldRequests_deletesOldCancelledRequests() {
        Instant cutoffDate = clock.instant().minus(90, ChronoUnit.DAYS);
        List<EmailChangeStatus> statuses = List.of(
                EmailChangeStatus.CONFIRMED,
                EmailChangeStatus.CANCELLED,
                EmailChangeStatus.EXPIRED
        );

        when(emailChangeRequestRepository.deleteOldRequests(statuses, cutoffDate)).thenReturn(3);

        scheduler.cleanupOldRequests();

        verify(emailChangeRequestRepository).deleteOldRequests(statuses, cutoffDate);
    }

    @Test
    void cleanupOldRequests_deletesOldExpiredRequests() {
        Instant cutoffDate = clock.instant().minus(90, ChronoUnit.DAYS);
        List<EmailChangeStatus> statuses = List.of(
                EmailChangeStatus.CONFIRMED,
                EmailChangeStatus.CANCELLED,
                EmailChangeStatus.EXPIRED
        );

        when(emailChangeRequestRepository.deleteOldRequests(statuses, cutoffDate)).thenReturn(2);

        scheduler.cleanupOldRequests();

        verify(emailChangeRequestRepository).deleteOldRequests(statuses, cutoffDate);
    }

    @Test
    void cleanupOldRequests_doesNotDeletePendingRequests() {
        Instant cutoffDate = clock.instant().minus(90, ChronoUnit.DAYS);
        List<EmailChangeStatus> statuses = List.of(
                EmailChangeStatus.CONFIRMED,
                EmailChangeStatus.CANCELLED,
                EmailChangeStatus.EXPIRED
        );

        when(emailChangeRequestRepository.deleteOldRequests(statuses, cutoffDate)).thenReturn(0);

        scheduler.cleanupOldRequests();

        verify(emailChangeRequestRepository).deleteOldRequests(statuses, cutoffDate);
        verify(emailChangeRequestRepository, never()).deleteOldRequests(argThat(list -> list.contains(EmailChangeStatus.PENDING)), any());
    }

    @Test
    void cleanupOldRequests_doesNotDeleteRequestsYoungerThan90Days() {
        Instant cutoffDate = clock.instant().minus(90, ChronoUnit.DAYS);
        List<EmailChangeStatus> statuses = List.of(
                EmailChangeStatus.CONFIRMED,
                EmailChangeStatus.CANCELLED,
                EmailChangeStatus.EXPIRED
        );

        when(emailChangeRequestRepository.deleteOldRequests(statuses, cutoffDate)).thenReturn(0);

        scheduler.cleanupOldRequests();

        verify(emailChangeRequestRepository).deleteOldRequests(statuses, cutoffDate);
    }

    @Test
    void cleanupOldRequests_handlesEmptySelection() {
        Instant cutoffDate = clock.instant().minus(90, ChronoUnit.DAYS);
        List<EmailChangeStatus> statuses = List.of(
                EmailChangeStatus.CONFIRMED,
                EmailChangeStatus.CANCELLED,
                EmailChangeStatus.EXPIRED
        );

        when(emailChangeRequestRepository.deleteOldRequests(statuses, cutoffDate)).thenReturn(0);

        scheduler.cleanupOldRequests();

        verify(emailChangeRequestRepository).deleteOldRequests(statuses, cutoffDate);
    }

    @Test
    void cleanupOldRequests_usesCorrectCutoffDate() {
        Instant expectedCutoff = clock.instant().minus(90, ChronoUnit.DAYS);
        List<EmailChangeStatus> statuses = List.of(
                EmailChangeStatus.CONFIRMED,
                EmailChangeStatus.CANCELLED,
                EmailChangeStatus.EXPIRED
        );

        when(emailChangeRequestRepository.deleteOldRequests(statuses, expectedCutoff)).thenReturn(1);

        scheduler.cleanupOldRequests();

        verify(emailChangeRequestRepository).deleteOldRequests(statuses, expectedCutoff);
    }
}
