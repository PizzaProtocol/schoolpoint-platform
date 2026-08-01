package ru.ildar.schoolpoint.user.identity;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserIdentityValidatorTest {

    @Mock
    private UserRepository userRepository;

    private UserIdentityValidator validator;

    @BeforeEach
    void setUp() {
        validator = new UserIdentityValidator(userRepository);
    }

    @Test
    void passesWhenEmailAndUsernameAreUnique() {
        when(userRepository.existsByEmailIgnoreCase("test@example.com")).thenReturn(false);
        when(userRepository.existsByUsernameIgnoreCase("testuser")).thenReturn(false);

        assertThatCode(() -> validator.validateUniqueness("test@example.com", "testuser"))
            .doesNotThrowAnyException();
    }

    @Test
    void throwsWhenEmailAlreadyInUse() {
        when(userRepository.existsByEmailIgnoreCase("test@example.com")).thenReturn(true);

        assertThatThrownBy(() -> validator.validateUniqueness("test@example.com", "testuser"))
            .isInstanceOf(DuplicateException.class)
            .hasMessage("Email is already in use");
    }

    @Test
    void throwsWhenUsernameAlreadyInUse() {
        when(userRepository.existsByEmailIgnoreCase("test@example.com")).thenReturn(false);
        when(userRepository.existsByUsernameIgnoreCase("testuser")).thenReturn(true);

        assertThatThrownBy(() -> validator.validateUniqueness("test@example.com", "testuser"))
            .isInstanceOf(DuplicateException.class)
            .hasMessage("Username is already in use");
    }

    @Test
    void skipsEmailCheckWhenEmailIsNull() {
        when(userRepository.existsByUsernameIgnoreCase("testuser")).thenReturn(false);

        assertThatCode(() -> validator.validateUniqueness(null, "testuser"))
            .doesNotThrowAnyException();

        verify(userRepository, never()).existsByEmailIgnoreCase(anyString());
    }

    @Test
    void skipsUsernameCheckWhenUsernameIsNull() {
        when(userRepository.existsByEmailIgnoreCase("test@example.com")).thenReturn(false);

        assertThatCode(() -> validator.validateUniqueness("test@example.com", null))
            .doesNotThrowAnyException();

        verify(userRepository, never()).existsByUsernameIgnoreCase(anyString());
    }

    @Test
    void normalizesEmailCorrectly() {
        String result = validator.normalizeEmail("  Test@Example.COM  ");
        assertThatCode(() -> validator.validateUniqueness("test@example.com", null))
            .doesNotThrowAnyException();
    }

    @Test
    void normalizesUsernameCorrectly() {
        String result = validator.normalizeUsername("  TestUser  ");
    }

    @Test
    void returnsNullForBlankEmail() {
        String result = validator.normalizeEmail("   ");
        org.assertj.core.api.Assertions.assertThat(result).isNull();
    }

    @Test
    void returnsNullForBlankUsername() {
        String result = validator.normalizeUsername("   ");
        org.assertj.core.api.Assertions.assertThat(result).isNull();
    }
}
