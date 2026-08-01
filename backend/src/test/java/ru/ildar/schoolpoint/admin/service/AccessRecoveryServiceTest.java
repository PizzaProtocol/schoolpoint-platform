package ru.ildar.schoolpoint.admin.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.admin.dto.PasswordCreationMode;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.admin.dto.PasswordResetResult;
import ru.ildar.schoolpoint.user.dto.PasswordResetResponse;
import ru.ildar.schoolpoint.audit.event.AuditDomainEvent;
import ru.ildar.schoolpoint.user.service.PasswordResetService;
import ru.ildar.schoolpoint.auth.service.PasswordService;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.security.SecureRandom;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AccessRecoveryServiceTest {
    private static final Long ACTOR_ID = 1L;
    private static final String ACTOR_USERNAME = "admin";
    private static final Long USER_A = 10L;
    private static final Long USER_B = 20L;
    private static final String USERNAME_A = "ivanov";
    private static final String USERNAME_B = "petrov";
    private static final String TEMP_PWD = "TempPass123!";
    private static final String MANUAL_PWD = "ManualPass1!";

    @Mock private PasswordResetService passwordResetService;
    @Mock private Audit audit;
    @Mock private PasswordService passwordService;
    @Captor private ArgumentCaptor<AuditDomainEvent> auditCaptor;

    private AccessRecoveryService service;

    @BeforeEach
    void setUp() {
        lenient().when(audit.record()).thenAnswer(invocation ->
                mock(ru.ildar.schoolpoint.audit.dsl.AuditDsl.class, RETURNS_DEEP_STUBS));
        service = new AccessRecoveryService(passwordResetService, audit, new SecureRandom(), passwordService);
    }

    @Test
    void manualMode_withValidPassword() {
        when(passwordResetService.resetPassword(eq(ACTOR_ID), any(), eq(USER_A), eq(MANUAL_PWD)))
                .thenReturn(new PasswordResetResponse(USER_A, USERNAME_A, true, MANUAL_PWD));
        List<PasswordResetResult> results = service.bulkResetPasswords(
                ACTOR_ID, ACTOR_USERNAME, List.of(USER_A), PasswordCreationMode.MANUAL, MANUAL_PWD);
        assertEquals(1, results.size());
        assertTrue(results.get(0).success());
        assertEquals(MANUAL_PWD, results.get(0).temporaryPassword());
        verify(passwordService).validateUserPassword(MANUAL_PWD);
    }

    @Test
    void manualMode_multipleUsers_appliesSamePassword() {
        when(passwordResetService.resetPassword(eq(ACTOR_ID), any(), eq(USER_A), eq(MANUAL_PWD)))
                .thenReturn(new PasswordResetResponse(USER_A, USERNAME_A, true, MANUAL_PWD));
        when(passwordResetService.resetPassword(eq(ACTOR_ID), any(), eq(USER_B), eq(MANUAL_PWD)))
                .thenReturn(new PasswordResetResponse(USER_B, USERNAME_B, true, MANUAL_PWD));
        List<PasswordResetResult> results = service.bulkResetPasswords(
                ACTOR_ID, ACTOR_USERNAME, List.of(USER_A, USER_B), PasswordCreationMode.MANUAL, MANUAL_PWD);
        assertEquals(2, results.size());
        assertTrue(results.stream().allMatch(r -> r.success() && MANUAL_PWD.equals(r.temporaryPassword())));
        verify(passwordResetService, times(2)).resetPassword(eq(ACTOR_ID), any(), any(), eq(MANUAL_PWD));
    }

    @Test
    void manualMode_nullPassword_throws400() {
        assertThrows(BusinessException.class,
                () -> service.bulkResetPasswords(ACTOR_ID, ACTOR_USERNAME, List.of(USER_A), PasswordCreationMode.MANUAL, null));
        verifyNoInteractions(passwordResetService);
    }

    @Test
    void manualMode_emptyPassword_throws400() {
        assertThrows(BusinessException.class,
                () -> service.bulkResetPasswords(ACTOR_ID, ACTOR_USERNAME, List.of(USER_A), PasswordCreationMode.MANUAL, ""));
    }

    @Test
    void autoMode_generatesPassword() {
        when(passwordResetService.resetPassword(eq(ACTOR_ID), any(), eq(USER_A), anyString()))
                .thenReturn(new PasswordResetResponse(USER_A, USERNAME_A, true, TEMP_PWD));
        List<PasswordResetResult> results = service.bulkResetPasswords(
                ACTOR_ID, ACTOR_USERNAME, List.of(USER_A), PasswordCreationMode.AUTO, null);
        assertFalse(results.isEmpty());
        verify(passwordResetService).resetPassword(eq(ACTOR_ID), any(), eq(USER_A), anyString());
    }

    @Test
    void autoMode_withPassword_throws400() {
        assertThrows(BusinessException.class,
                () -> service.bulkResetPasswords(ACTOR_ID, ACTOR_USERNAME, List.of(USER_A), PasswordCreationMode.AUTO, MANUAL_PWD));
    }

    @Test
    void autoMode_withBlankPassword_treatedAsNoPassword() {
        List<PasswordResetResult> results = service.bulkResetPasswords(
                ACTOR_ID, ACTOR_USERNAME, List.of(USER_A), PasswordCreationMode.AUTO, "");
        assertFalse(results.isEmpty());
    }

    @Test
    void nullMode_throws400() {
        assertThrows(BusinessException.class,
                () -> service.bulkResetPasswords(ACTOR_ID, ACTOR_USERNAME, List.of(USER_A), null, null));
    }

    @Test
    void nullActorId_throwsBusinessException() {
        assertThrows(BusinessException.class,
                () -> service.bulkResetPasswords(null, ACTOR_USERNAME, List.of(USER_A), PasswordCreationMode.AUTO, null));
    }

    @Test
    void nullUserIds_throwsBusinessException() {
        assertThrows(BusinessException.class,
                () -> service.bulkResetPasswords(ACTOR_ID, ACTOR_USERNAME, null, PasswordCreationMode.AUTO, null));
    }

    @Test
    void emptyUserIds_throwsBusinessException() {
        assertThrows(BusinessException.class,
                () -> service.bulkResetPasswords(ACTOR_ID, ACTOR_USERNAME, List.of(), PasswordCreationMode.AUTO, null));
    }

    @Test
    void exceedsMaxBulkSize_throwsBusinessException() {
        Long[] ids = new Long[101];
        Arrays.setAll(ids, i -> (long) i);
        assertThrows(BusinessException.class,
                () -> service.bulkResetPasswords(ACTOR_ID, ACTOR_USERNAME, Arrays.asList(ids), PasswordCreationMode.AUTO, null));
    }

    @Test
    void maxBulkSize_succeeds() {
        Long[] ids = new Long[100];
        Arrays.setAll(ids, i -> (long) (i + 100));
        for (Long id : ids) {
            when(passwordResetService.resetPassword(eq(ACTOR_ID), any(), eq(id), anyString()))
                    .thenReturn(new PasswordResetResponse(id, "user" + id, true, TEMP_PWD));
        }
        List<PasswordResetResult> results = service.bulkResetPasswords(
                ACTOR_ID, ACTOR_USERNAME, Arrays.asList(ids), PasswordCreationMode.AUTO, null);
        assertEquals(100, results.size());
        assertTrue(results.stream().allMatch(PasswordResetResult::success));
    }

    @Test
    void allNullUserIds_returnsErrorResults() {
        List<PasswordResetResult> results = service.bulkResetPasswords(
                ACTOR_ID, ACTOR_USERNAME, Arrays.asList(null, null, null), PasswordCreationMode.AUTO, null);
        assertFalse(results.get(0).success());
        assertTrue(results.get(0).error().contains("must not be null"));
    }

    @Test
    void duplicateUserIds_processedOnce() {
        List<PasswordResetResult> results = service.bulkResetPasswords(
                ACTOR_ID, ACTOR_USERNAME, List.of(USER_A, USER_A, USER_A), PasswordCreationMode.AUTO, null);
        assertFalse(results.isEmpty());
        verify(passwordResetService, times(1)).resetPassword(eq(ACTOR_ID), any(), eq(USER_A), anyString());
    }

    @Test
    void selfReset_returnsErrorResult() {
        List<PasswordResetResult> results = service.bulkResetPasswords(
                ACTOR_ID, ACTOR_USERNAME, List.of(ACTOR_ID), PasswordCreationMode.AUTO, null);
        assertTrue(results.get(0).error().contains("Cannot reset your own password"));
    }

    @Test
    void selfResetAmongOthers_skipsSelf() {
        when(passwordResetService.resetPassword(eq(ACTOR_ID), any(), eq(USER_B), anyString()))
                .thenReturn(new PasswordResetResponse(USER_B, USERNAME_B, true, TEMP_PWD));
        List<PasswordResetResult> results = service.bulkResetPasswords(
                ACTOR_ID, ACTOR_USERNAME, List.of(USER_A, ACTOR_ID, USER_B), PasswordCreationMode.AUTO, null);
        assertEquals(3, results.size());
        assertFalse(results.get(1).success());
        assertTrue(results.get(1).error().contains("Cannot reset your own password"));
        assertTrue(results.get(2).success());
    }

    @Test
    void nullUserIdInList_skipsWithError() {
        List<PasswordResetResult> results = service.bulkResetPasswords(
                ACTOR_ID, ACTOR_USERNAME, Arrays.asList(USER_A, null, USER_B), PasswordCreationMode.AUTO, null);
        assertTrue(results.get(1).error().contains("must not be null"));
    }

    @Test
    void runtimeException_maskedToSystemError() {
        when(passwordResetService.resetPassword(eq(ACTOR_ID), any(), eq(USER_A), anyString()))
                .thenThrow(new RuntimeException("Internal DB error: connection timeout"));
        List<PasswordResetResult> results = service.bulkResetPasswords(
                ACTOR_ID, ACTOR_USERNAME, List.of(USER_A), PasswordCreationMode.AUTO, null);
        assertEquals("Unexpected system error", results.get(0).error());
    }

    @Test
    void partialSuccess_returnsMixedResults() {
        when(passwordResetService.resetPassword(eq(ACTOR_ID), any(), eq(USER_A), anyString()))
                .thenReturn(new PasswordResetResponse(USER_A, USERNAME_A, true, TEMP_PWD));
        when(passwordResetService.resetPassword(eq(ACTOR_ID), any(), eq(USER_B), anyString()))
                .thenThrow(new BusinessException("Failure for " + USER_B));
        List<PasswordResetResult> results = service.bulkResetPasswords(
                ACTOR_ID, ACTOR_USERNAME, List.of(USER_A, USER_B), PasswordCreationMode.AUTO, null);
        assertEquals(USERNAME_A, results.get(0).username());
        assertEquals("Failure for " + USER_B, results.get(1).error());
    }
}
