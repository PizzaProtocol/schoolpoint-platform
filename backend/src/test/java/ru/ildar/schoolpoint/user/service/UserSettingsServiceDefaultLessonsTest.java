package ru.ildar.schoolpoint.user.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.DisplayName;
import org.mockito.Mockito;

import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.user.entity.CreationAttributes;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Instant;
import java.util.Optional;

class UserSettingsServiceDefaultLessonsTest {

    private static final Long USER_ID = 1L;

    private static final CreationAttributes ATTRS = new CreationAttributes(
            UserStatus.ACTIVE, false, false, Instant.now());

    private final UserRepository userRepository = Mockito.mock(UserRepository.class);
    private final UserSettingsService service = new UserSettingsService(userRepository, null, null);

    private static UserEntity userWithId(Long id, Integer defaultLessonsPerTopic) {
        UserEntity user = new UserEntity("user", "user@test.com", "hash", "User",
                null, null, ATTRS);
        user.setId(id);
        user.setDefaultLessonsPerTopic(defaultLessonsPerTopic);
        return user;
    }

    @Test
    @DisplayName("сохранённое значение 7 возвращается как 7")
    void getDefaultLessonsPerTopic_returnsStoredValue() {
        when(userRepository.findNonDeletedById(USER_ID))
                .thenReturn(Optional.of(userWithId(USER_ID, 7)));

        Integer result = service.getDefaultLessonsPerTopic(USER_ID);

        assertThat(result).isEqualTo(7);
    }

    @Test
    @DisplayName("null в сущности возвращает DEFAULT_LESSONS_PER_TOPIC")
    void getDefaultLessonsPerTopic_nullValue_returnsDefault() {
        when(userRepository.findNonDeletedById(USER_ID))
                .thenReturn(Optional.of(userWithId(USER_ID, null)));

        Integer result = service.getDefaultLessonsPerTopic(USER_ID);

        assertThat(result).isEqualTo(UserSettingsService.DEFAULT_LESSONS_PER_TOPIC);
    }

    @Test
    @DisplayName("findNonDeletedById возвращает Optional.empty() -> NotFoundException")
    void getDefaultLessonsPerTopic_userNotFound_throwsNotFound() {
        when(userRepository.findNonDeletedById(USER_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getDefaultLessonsPerTopic(USER_ID))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    @DisplayName("валидные значения 1, 25, 50 вызывают репозиторий и возвращают значение")
    void updateDefaultLessonsPerTopic_validValues_callsRepository() {
        when(userRepository.updateDefaultLessonsPerTopic(USER_ID, 1)).thenReturn(1);
        when(userRepository.updateDefaultLessonsPerTopic(USER_ID, 25)).thenReturn(1);
        when(userRepository.updateDefaultLessonsPerTopic(USER_ID, 50)).thenReturn(1);

        assertThat(service.updateDefaultLessonsPerTopic(USER_ID, 1)).isEqualTo(1);
        assertThat(service.updateDefaultLessonsPerTopic(USER_ID, 25)).isEqualTo(25);
        assertThat(service.updateDefaultLessonsPerTopic(USER_ID, 50)).isEqualTo(50);

        verify(userRepository).updateDefaultLessonsPerTopic(USER_ID, 1);
        verify(userRepository).updateDefaultLessonsPerTopic(USER_ID, 25);
        verify(userRepository).updateDefaultLessonsPerTopic(USER_ID, 50);
    }

    @Test
    @DisplayName("0, 51, null дают IllegalArgumentException и verifyNoInteractions")
    void updateDefaultLessonsPerTopic_invalidValues_throwsIllegalArgument() {
        assertThatThrownBy(() -> service.updateDefaultLessonsPerTopic(USER_ID, 0))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.updateDefaultLessonsPerTopic(USER_ID, 51))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.updateDefaultLessonsPerTopic(USER_ID, null))
                .isInstanceOf(IllegalArgumentException.class);

        verifyNoInteractions(userRepository);
    }

    @Test
    @DisplayName("updateDefaultLessonsPerTopic репозитория возвращает 0 -> NotFoundException")
    void updateDefaultLessonsPerTopic_repositoryReturnsZero_throwsNotFound() {
        when(userRepository.updateDefaultLessonsPerTopic(USER_ID, 10)).thenReturn(0);

        assertThatThrownBy(() -> service.updateDefaultLessonsPerTopic(USER_ID, 10))
                .isInstanceOf(NotFoundException.class);
    }
}
