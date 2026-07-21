package ru.ildar.schoolpoint.user.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.user.entity.*;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class UserStatusServiceTest {

    private UserRepository userRepository;
    private UserLifecycleService userLifecycleService;
    private ru.ildar.schoolpoint.audit.dsl.Audit audit;
    private UserStatusService userStatusService;

    private UserEntity admin;
    private UserEntity target;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        userLifecycleService = mock(UserLifecycleService.class);
        audit = mock(ru.ildar.schoolpoint.audit.dsl.Audit.class);
        userStatusService = new UserStatusService(userRepository, userLifecycleService, audit);

        admin = UserTestBuilder.aUser().withId(1L).build();
        admin.setRole(createRole("ADMINISTRATOR"));

        target = UserTestBuilder.aUser().withId(2L).build();
        target.setRole(createRole("STUDENT"));
    }

    @Test
    void lockUser_success() {
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(admin));
        when(userRepository.findById(2L)).thenReturn(Optional.of(target));

        userStatusService.lockUser(2L, 1L, "Violation of rules");

        verify(userLifecycleService).block(target, "Violation of rules", admin);
    }

    @Test
    void lockUser_cannotLockSelf() {
        assertThrows(BusinessException.class,
            () -> userStatusService.lockUser(1L, 1L, "test"));
    }

    @Test
    void unlockUser_success() {
        target.transitionTo(UserStatus.BLOCKED, new StatusMetadata(1L, "admin", "ADMINISTRATOR", Instant.now()));
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(admin));
        when(userRepository.findById(2L)).thenReturn(Optional.of(target));

        userStatusService.unlockUser(2L, 1L);

        verify(userLifecycleService).administrativeActivate(target, "Unlocked by administrator", admin);
    }

    @Test
    void unlockUser_delegatesToLifecycleService() {
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(admin));
        when(userRepository.findById(2L)).thenReturn(Optional.of(target));

        userStatusService.unlockUser(2L, 1L);

        verify(userLifecycleService).administrativeActivate(target, "Unlocked by administrator", admin);
    }

    @Test
    void deleteUser_success() {
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(admin));
        when(userRepository.findById(2L)).thenReturn(Optional.of(target));

        userStatusService.deleteUser(2L, 1L, "Violation of rules");

        verify(userLifecycleService).softDelete(target, "Violation of rules", admin);
    }

    @Test
    void deleteUser_cannotDeleteSelf() {
        assertThrows(BusinessException.class,
            () -> userStatusService.deleteUser(1L, 1L, "test"));
    }

    @Test
    void restoreUser_success() {
        target.transitionTo(UserStatus.DELETED, new StatusMetadata(1L, "admin", "ADMINISTRATOR", Instant.now()));
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(admin));
        when(userRepository.findById(2L)).thenReturn(Optional.of(target));

        userStatusService.restoreUser(2L, 1L);

        verify(userLifecycleService).restore(target, "Restored by administrator", admin);
    }

    @Test
    void restoreUser_delegatesToLifecycleService() {
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(admin));
        when(userRepository.findById(2L)).thenReturn(Optional.of(target));

        userStatusService.restoreUser(2L, 1L);

        verify(userLifecycleService).restore(target, "Restored by administrator", admin);
    }

    @Test
    void lockUser_throwsWhenTargetNotFound() {
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(admin));
        when(userRepository.findById(999L)).thenReturn(Optional.empty());

        assertThrows(NotFoundException.class,
            () -> userStatusService.lockUser(999L, 1L, "test"));
    }

    private static RoleEntity createRole(String code) {
        RoleCode roleCode = RoleCode.valueOf(code);
        return RoleEntity.builder()
            .code(roleCode)
            .build();
    }
}