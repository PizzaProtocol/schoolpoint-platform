package ru.ildar.schoolpoint.user.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.authorization.security.repository.RoleRepository;
import org.springframework.dao.DataIntegrityViolationException;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.preference.service.UserPreferenceService;
import ru.ildar.schoolpoint.user.entity.*;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class UserCreatorTest {

    private static final Clock FIXED_CLOCK = Clock.fixed(
        Instant.parse("2025-06-01T00:00:00Z"), ZoneId.of("UTC"));

    private UserRepository userRepository;
    private RoleRepository roleRepository;
    private UserPreferenceService userPreferenceService;
    private UserCreator userCreator;
    private UserFactory userFactory;

    private RoleEntity contentAuthorRole;
    private UserEntity savedUser;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        roleRepository = mock(RoleRepository.class);
        userPreferenceService = mock(UserPreferenceService.class);
        userFactory = new UserFactory(FIXED_CLOCK);

        contentAuthorRole = mock(RoleEntity.class);
        when(contentAuthorRole.getCode()).thenReturn(RoleCode.ADMINISTRATOR);

        savedUser = mock(UserEntity.class);
        when(savedUser.getId()).thenReturn(1L);
        when(savedUser.getUsername()).thenReturn("author1");
        when(userRepository.save(any(UserEntity.class))).thenReturn(savedUser);

        userCreator = new UserCreator(userFactory, roleRepository, userRepository, userPreferenceService);
    }

    @Test
    void createsUserWithRoleAssignment() {
        UserCreationSpec spec = new UserCreationSpec(
            "author1", "author@test.com", "hashedPwd",
            "Author One", null, null);
        UserCreationPolicy policy = UserCreationPolicy.activeUser();

        when(roleRepository.findByCode(RoleCode.ADMINISTRATOR))
            .thenReturn(Optional.of(contentAuthorRole));

        UserEntity result = userCreator.create(spec, policy, RoleCode.ADMINISTRATOR);

        assertThat(result).isSameAs(savedUser);
        verify(roleRepository).findByCode(RoleCode.ADMINISTRATOR);
        verify(userRepository).save(any(UserEntity.class));
        verify(userPreferenceService).createDefaultPreferences(savedUser);
    }

    @Test
    void throwsExceptionWhenRoleMissingFromDatabase() {
        UserCreationSpec spec = new UserCreationSpec(
            "author1", "author@test.com", "hashedPwd",
            "Author One", null, null);
        UserCreationPolicy policy = UserCreationPolicy.activeUser();

        when(roleRepository.findByCode(RoleCode.ADMINISTRATOR))
            .thenReturn(Optional.empty());

        assertThatThrownBy(() ->
            userCreator.create(spec, policy, RoleCode.ADMINISTRATOR))
            .isInstanceOf(BusinessException.class)
            .hasMessageContaining("ADMINISTRATOR");

        verify(userRepository, never()).save(any());
        verify(userPreferenceService, never()).createDefaultPreferences(any());
    }

    @Test
    void mapsUniqueViolationToDuplicateException() {
        UserCreationSpec spec = new UserCreationSpec(
            "author1", "author@test.com", "hashedPwd",
            "Author One", null, null);
        UserCreationPolicy policy = UserCreationPolicy.activeUser();

        SQLException sqlException = new SQLException("duplicate key value", "23505");
        DataIntegrityViolationException die =
            new DataIntegrityViolationException("could not execute batch", sqlException);

        when(roleRepository.findByCode(RoleCode.ADMINISTRATOR))
            .thenReturn(Optional.of(contentAuthorRole));
        when(userRepository.save(any(UserEntity.class))).thenThrow(die);

        assertThatThrownBy(() ->
            userCreator.create(spec, policy, RoleCode.ADMINISTRATOR))
            .isInstanceOf(DuplicateException.class);

        verify(userPreferenceService, never()).createDefaultPreferences(any());
    }

    @Test
    void rethrowsNonUniqueDataIntegrityViolation() {
        UserCreationSpec spec = new UserCreationSpec(
            "author1", "author@test.com", "hashedPwd",
            "Author One", null, null);
        UserCreationPolicy policy = UserCreationPolicy.activeUser();

        SQLException sqlException = new SQLException("foreign key violation", "23503");
        DataIntegrityViolationException die =
            new DataIntegrityViolationException("could not execute batch", sqlException);

        when(roleRepository.findByCode(RoleCode.ADMINISTRATOR))
            .thenReturn(Optional.of(contentAuthorRole));
        when(userRepository.save(any(UserEntity.class))).thenThrow(die);

        assertThatThrownBy(() ->
            userCreator.create(spec, policy, RoleCode.ADMINISTRATOR))
            .isInstanceOf(DataIntegrityViolationException.class);

        verify(userPreferenceService, never()).createDefaultPreferences(any());
    }

    @Test
    void createsPreferencesAfterSave() {
        UserCreationSpec spec = new UserCreationSpec(
            "teacher1", "teacher@test.com", "hashedPwd",
            "Teacher One", null, null);
        UserCreationPolicy policy = UserCreationPolicy.activeUser();
        RoleEntity teacherRole = mock(RoleEntity.class);
        when(teacherRole.getCode()).thenReturn(RoleCode.TEACHER);

        when(roleRepository.findByCode(RoleCode.TEACHER))
            .thenReturn(Optional.of(teacherRole));

        userCreator.create(spec, policy, RoleCode.TEACHER);

        verify(userRepository).save(any(UserEntity.class));
        verify(userPreferenceService).createDefaultPreferences(any(UserEntity.class));
    }
}
