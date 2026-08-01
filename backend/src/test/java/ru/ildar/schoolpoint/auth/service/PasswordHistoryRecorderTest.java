package ru.ildar.schoolpoint.auth.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.user.entity.PasswordHistoryEntity;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;
import ru.ildar.schoolpoint.user.repository.PasswordHistoryRepository;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class PasswordHistoryRecorderTest {

    @Mock private PasswordHistoryRepository repository;

    @Test
    void jpaRecorder_persistsPreviousHashWithActorAndReason() {
        JpaPasswordHistoryRecorder recorder = new JpaPasswordHistoryRecorder(repository);
        UserEntity user = UserTestBuilder.aUser().withId(7L).build();
        Instant changedAt = Instant.parse("2025-01-01T00:00:00Z");
        PasswordChangeActor actor = new PasswordChangeActor(9L, "operator");

        recorder.record(user, "oldHash", PasswordChangeReason.ADMIN_RESET, actor, changedAt);

        verify(repository).save(argThat(entity -> {
            assertThat(entity.getUserId()).isEqualTo(7L);
            assertThat(entity.getPasswordHash()).isEqualTo("oldHash");
            assertThat(entity.getChangedAt()).isEqualTo(changedAt);
            assertThat(entity.getChangedByUserId()).isEqualTo(9L);
            assertThat(entity.getChangedByUsername()).isEqualTo("operator");
            assertThat(entity.getChangeReason()).isEqualTo(PasswordChangeReason.ADMIN_RESET);
            return true;
        }));
    }

    @Test
    void jpaRecorder_skipsNullPreviousHash() {
        JpaPasswordHistoryRecorder recorder = new JpaPasswordHistoryRecorder(repository);
        UserEntity user = UserTestBuilder.aUser().withId(7L).build();

        recorder.record(user, null, PasswordChangeReason.USER_CHANGE, null, Instant.now());

        verifyNoInteractions(repository);
    }

    @Test
    void noOpRecorder_doesNothing() {
        NoOpPasswordHistoryRecorder recorder = new NoOpPasswordHistoryRecorder();
        UserEntity user = UserTestBuilder.aUser().build();

        recorder.record(user, "oldHash", PasswordChangeReason.USER_CHANGE, null, Instant.now());

        verifyNoInteractions(repository);
    }
}
