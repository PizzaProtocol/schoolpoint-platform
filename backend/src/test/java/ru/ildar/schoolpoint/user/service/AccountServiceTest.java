package ru.ildar.schoolpoint.user.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.user.entity.*;
import ru.ildar.schoolpoint.user.exception.CannotDeleteLastSystemAdminException;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Clock;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AccountServiceTest {

    private UserRepository userRepository;
    private UserLifecycleService userLifecycleService;
    private ApplicationEventPublisher eventPublisher;
    private Audit audit;
    private AccountService accountService;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        userLifecycleService = mock(UserLifecycleService.class);
        eventPublisher = mock(ApplicationEventPublisher.class);
        audit = mock(Audit.class);
        accountService = new AccountService(userRepository, userLifecycleService, audit);
    }

    @Test
    void deleteAccount_delegatesToLifecycleService() {
        UserEntity user = UserTestBuilder.aUser()
            .withRole("STUDENT")
            .withId(1L)
            .build();

        when(userRepository.findNonDeletedById(1L)).thenReturn(Optional.of(user));

        accountService.deleteAccount(new CurrentUser(1L, "test", false));

        verify(userLifecycleService).softDelete(user, "User-initiated account deletion", user);
    }

    @Test
    void deleteAccount_throwsBusinessExceptionWhenAlreadyDeleted() {
        when(userRepository.findNonDeletedById(1L)).thenReturn(Optional.empty());

        BusinessException ex = assertThrows(
                BusinessException.class,
                () -> accountService.deleteAccount(new CurrentUser(1L, "test", false))
        );

        assertEquals("Account already deleted", ex.getMessage());
        verify(userLifecycleService, never()).softDelete(any(), any(), any());
    }

    @Test
    void deleteAccount_propagatesCannotDeleteLastSystemAdminException() {
        UserEntity adminUser = UserTestBuilder.aUser()
            .withRole("ADMINISTRATOR")
            .withId(1L)
            .build();

        when(userRepository.findNonDeletedById(1L)).thenReturn(Optional.of(adminUser));
        doThrow(new CannotDeleteLastSystemAdminException())
                .when(userLifecycleService).softDelete(any(), any(), any());

        CannotDeleteLastSystemAdminException ex = assertThrows(
                CannotDeleteLastSystemAdminException.class,
                () -> accountService.deleteAccount(new CurrentUser(1L, "test", false))
        );

        assertEquals("CANNOT_DELETE_LAST_SYSTEM_ADMIN", ex.getCode());
        verify(userLifecycleService).softDelete(adminUser, "User-initiated account deletion", adminUser);
    }
}
