package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProgramTargetUserResolverTest {

    private static final Long USER_ID = 42L;

    @Mock
    private UserRepository userRepository;

    private ProgramTargetUserResolver resolver;

    @BeforeEach
    void setUp() {
        resolver = new ProgramTargetUserResolver(userRepository);
    }

    @Test
    void resolve_existingUser_returnsFoundEntity() {
        UserEntity user = new UserEntity();
        user.setDefaultLessonsPerTopic(7);
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));

        UserEntity result = resolver.resolve(USER_ID);

        assertThat(result).isSameAs(user);
        assertThat(result.getDefaultLessonsPerTopic()).isEqualTo(7);
        verify(userRepository).findById(USER_ID);
    }

    @Test
    void resolve_missingUser_throwsNotFoundException() {
        when(userRepository.findById(USER_ID)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> resolver.resolve(USER_ID))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("User not found: " + USER_ID);

        verify(userRepository).findById(USER_ID);
    }

    @Test
    void resolve_nullUserId_throwsIllegalArgumentExceptionWithoutRepositoryCall() {
        assertThatThrownBy(() -> resolver.resolve(null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("userId must not be null");

        verifyNoInteractions(userRepository);
    }
}
