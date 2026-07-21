package ru.ildar.schoolpoint.user.entity;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.user.exception.CannotDeleteLastSystemAdminException;
import ru.ildar.schoolpoint.user.repository.UserRepository;
import ru.ildar.schoolpoint.user.repository.UserStatusHistoryRepository;
import ru.ildar.schoolpoint.user.service.AdministratorIntegrityService;

import java.time.Clock;
import java.time.Instant;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserLifecycleServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private UserStatusHistoryRepository historyRepository;

    @Mock
    private AdministratorIntegrityService administratorIntegrityService;

    private UserLifecycleService userLifecycleService;


    @BeforeEach
    void setUp() {
        Clock clock = Clock.systemUTC();
        userLifecycleService = new UserLifecycleService(userRepository, historyRepository, administratorIntegrityService, clock);
    }

    @Test
    void softDelete_regularUser_succeeds() {
        UserEntity user = createTestUser("STUDENT", UserStatus.ACTIVE);
        UserEntity actor = createTestUser("ADMINISTRATOR", UserStatus.ACTIVE);

        when(historyRepository.save(any(UserStatusHistory.class))).thenReturn(null);

        assertDoesNotThrow(() -> userLifecycleService.softDelete(user, "Test deletion", actor));

        verify(historyRepository).save(any(UserStatusHistory.class));
        verify(administratorIntegrityService).ensureSystemAdminCanBeDeleted(user);
    }

    @Test
    void softDelete_systemAdminWithMultiple_succeeds() {
        UserEntity adminUser = createTestUser("SYSTEM_ADMIN", UserStatus.ACTIVE);
        UserEntity actor = createTestUser("SYSTEM_ADMIN", UserStatus.ACTIVE);

        doNothing().when(administratorIntegrityService).ensureSystemAdminCanBeDeleted(adminUser);
        when(historyRepository.save(any(UserStatusHistory.class))).thenReturn(null);

        assertDoesNotThrow(() -> userLifecycleService.softDelete(adminUser, "Test deletion", actor));

        verify(administratorIntegrityService).ensureSystemAdminCanBeDeleted(adminUser);
        verify(historyRepository).save(any(UserStatusHistory.class));
    }

    @Test
    void softDelete_lastSystemAdmin_throwsException() {
        UserEntity lastAdmin = createTestUser("SYSTEM_ADMIN", UserStatus.ACTIVE);
        UserEntity actor = createTestUser("SYSTEM_ADMIN", UserStatus.ACTIVE);

        doThrow(new CannotDeleteLastSystemAdminException())
                .when(administratorIntegrityService).ensureSystemAdminCanBeDeleted(lastAdmin);

        CannotDeleteLastSystemAdminException ex = assertThrows(
                CannotDeleteLastSystemAdminException.class,
                () -> userLifecycleService.softDelete(lastAdmin, "Test deletion", actor)
        );

        assertEquals("CANNOT_DELETE_LAST_SYSTEM_ADMIN", ex.getCode());
        verify(administratorIntegrityService).ensureSystemAdminCanBeDeleted(lastAdmin);
        verify(userRepository, never()).save(any(UserEntity.class));
        verify(historyRepository, never()).save(any(UserStatusHistory.class));
    }

    @Test
    void softDelete_blockedSystemAdminWhenItIsTheLastSystemAdmin_throwsException() {
        UserEntity blockedAdmin = createTestUser("SYSTEM_ADMIN", UserStatus.BLOCKED);
        UserEntity actor = createTestUser("SYSTEM_ADMIN", UserStatus.ACTIVE);

        // Blocked users are counted as non-deleted, so if this is the only SYSTEM_ADMIN, deletion should fail
        doThrow(new CannotDeleteLastSystemAdminException())
                .when(administratorIntegrityService).ensureSystemAdminCanBeDeleted(blockedAdmin);

        CannotDeleteLastSystemAdminException ex = assertThrows(
                CannotDeleteLastSystemAdminException.class,
                () -> userLifecycleService.softDelete(blockedAdmin, "Test deletion", actor)
        );

        assertEquals("CANNOT_DELETE_LAST_SYSTEM_ADMIN", ex.getCode());
        verify(administratorIntegrityService).ensureSystemAdminCanBeDeleted(blockedAdmin);
        verify(userRepository, never()).save(any(UserEntity.class));
        verify(historyRepository, never()).save(any(UserStatusHistory.class));
    }

    @Test
    void softDelete_teacher_succeeds() {
        UserEntity teacher = createTestUser("TEACHER", UserStatus.ACTIVE);
        UserEntity actor = createTestUser("ADMINISTRATOR", UserStatus.ACTIVE);

        when(historyRepository.save(any(UserStatusHistory.class))).thenReturn(null);

        assertDoesNotThrow(() -> userLifecycleService.softDelete(teacher, "Test deletion", actor));

        verify(historyRepository).save(any(UserStatusHistory.class));
        verify(administratorIntegrityService).ensureSystemAdminCanBeDeleted(teacher);
    }

    @Test
    void softDelete_parent_succeeds() {
        UserEntity parent = createTestUser("PARENT", UserStatus.ACTIVE);
        UserEntity actor = createTestUser("ADMINISTRATOR", UserStatus.ACTIVE);

        when(historyRepository.save(any(UserStatusHistory.class))).thenReturn(null);

        assertDoesNotThrow(() -> userLifecycleService.softDelete(parent, "Test deletion", actor));

        verify(historyRepository).save(any(UserStatusHistory.class));
        verify(administratorIntegrityService).ensureSystemAdminCanBeDeleted(parent);
    }

    @Test
    void softDelete_systemAdminWithExactlyTwoSystemAdmins_succeeds() {
        UserEntity adminUser = createTestUser("SYSTEM_ADMIN", UserStatus.ACTIVE);
        UserEntity actor = createTestUser("SYSTEM_ADMIN", UserStatus.ACTIVE);

        doNothing().when(administratorIntegrityService).ensureSystemAdminCanBeDeleted(adminUser);
        when(historyRepository.save(any(UserStatusHistory.class))).thenReturn(null);

        assertDoesNotThrow(() -> userLifecycleService.softDelete(adminUser, "Test deletion", actor));

        verify(administratorIntegrityService).ensureSystemAdminCanBeDeleted(adminUser);
        verify(historyRepository).save(any(UserStatusHistory.class));
    }

    @Test
    void block_regularUser_succeeds() {
        UserEntity user = createTestUser("STUDENT", UserStatus.ACTIVE);
        UserEntity actor = createTestUser("ADMINISTRATOR", UserStatus.ACTIVE);

        when(historyRepository.save(any(UserStatusHistory.class))).thenReturn(null);

        assertDoesNotThrow(() -> userLifecycleService.block(user, "Test block", actor));

        verify(historyRepository).save(any(UserStatusHistory.class));
        verify(administratorIntegrityService, never()).ensureSystemAdminCanBeDeleted(any());
    }

    @Test
    void block_lastSystemAdmin_succeeds() {
        UserEntity lastSystemAdmin = createTestUser("SYSTEM_ADMIN", UserStatus.ACTIVE);
        UserEntity actor = createTestUser("SYSTEM_ADMIN", UserStatus.ACTIVE);

        when(historyRepository.save(any(UserStatusHistory.class))).thenReturn(null);

        // Blocking should not check SYSTEM_ADMIN count - only deletion does
        assertDoesNotThrow(() -> userLifecycleService.block(lastSystemAdmin, "Test block", actor));

        verify(historyRepository).save(any(UserStatusHistory.class));
        verify(administratorIntegrityService, never()).ensureSystemAdminCanBeDeleted(any());
    }

    @Test
    void restoreShouldTransitionDeletedUserToActive() {
        UserEntity user = createTestUser("STUDENT", UserStatus.DELETED);
        UserEntity actor = createTestUser("ADMINISTRATOR", UserStatus.ACTIVE);

        when(historyRepository.save(any(UserStatusHistory.class))).thenReturn(null);

        assertDoesNotThrow(() -> userLifecycleService.restore(user, "Admin decision", actor));

        assertEquals(UserStatus.ACTIVE, user.getStatus());
        verify(historyRepository).save(argThat(entry ->
            entry.getNewStatus() == UserStatus.ACTIVE
                && entry.getOldStatus() == UserStatus.DELETED
        ));
    }

    @Test
    void restoreInvokesAdministratorIntegrityCheck() {
        UserEntity user = createTestUser("STUDENT", UserStatus.DELETED);
        UserEntity actor = createTestUser("ADMINISTRATOR", UserStatus.ACTIVE);

        when(historyRepository.save(any(UserStatusHistory.class))).thenReturn(null);

        userLifecycleService.restore(user, "Admin decision", actor);

        verify(administratorIntegrityService).ensureSystemAdminCanBeRestored(user);
    }

    @Test
    void restore_throwsWhenNotDeleted() {
        UserEntity user = createTestUser("STUDENT", UserStatus.ACTIVE);
        UserEntity actor = createTestUser("ADMINISTRATOR", UserStatus.ACTIVE);

        assertThrows(BusinessException.class,
            () -> userLifecycleService.restore(user, "Admin decision", actor));

        verify(historyRepository, never()).save(any());
    }

    @Test
    void everyUserStatusHasTransitionPolicy() {
        for (UserStatus status : UserStatus.values()) {
            assertTrue(UserLifecycleService.ALLOWED_TRANSITIONS.containsKey(status),
                "Missing transition policy for " + status);
        }
    }

    private UserEntity createTestUser(String roleCode, UserStatus status) {
        UserEntity user = new UserEntity();
        user.setId(1L);
        if (roleCode != null) {
            ru.ildar.schoolpoint.authorization.security.entity.RoleEntity role = ru.ildar.schoolpoint.authorization.security.entity.RoleEntity.builder()
                .code(ru.ildar.schoolpoint.authorization.security.model.RoleCode.valueOf(roleCode))
                .build();
            user.setRole(role);
        }
        user.transitionTo(status, new StatusMetadata(0L, "test", "TEST", Instant.now()));
        return user;
    }
}
