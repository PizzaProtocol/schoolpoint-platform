package ru.ildar.schoolpoint.roleassignment;

import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import ru.ildar.schoolpoint.roleassignment.dto.UserSearchResponse;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class RoleAssignmentSearchTest extends BaseRoleAssignmentTest {

    @Test
    void searchUsers_textInput_usesLikePattern() {
        UserEntity user = mockUser(1L, "user@test.com", UserStatus.ACTIVE, null);
        when(userRepository.searchForRoleAssignmentByText(eq("%test%"), any()))
            .thenReturn(new PageImpl<>(List.of(user)));

        Page<UserSearchResponse> result = service.searchUsers("test", PageRequest.of(0, 20));

        assertEquals(1, result.getTotalElements());
        assertEquals("user@test.com", result.getContent().getFirst().email());
        assertEquals(UserStatus.ACTIVE.getTranslationKey().toUpperCase(), result.getContent().getFirst().status());
    }

    @Test
    void searchUsers_percentInInput_isEscaped() {
        UserEntity user = mockUser(1L, "100percent@test.com", UserStatus.ACTIVE, null);
        when(userRepository.searchForRoleAssignmentByText(eq("%100!%%"), any()))
            .thenReturn(new PageImpl<>(List.of(user)));

        Page<UserSearchResponse> result = service.searchUsers("100%", PageRequest.of(0, 20));

        assertEquals(1, result.getTotalElements());
    }

    @Test
    void searchUsers_underscoreInInput_isEscaped() {
        UserEntity user = mockUser(1L, "user_name@test.com", UserStatus.ACTIVE, null);
        when(userRepository.searchForRoleAssignmentByText(eq("%user!_name%"), any()))
            .thenReturn(new PageImpl<>(List.of(user)));

        Page<UserSearchResponse> result = service.searchUsers("user_name", PageRequest.of(0, 20));

        assertEquals(1, result.getTotalElements());
    }

    @Test
    void searchUsers_exclamationInInput_isEscaped() {
        UserEntity user = mockUser(1L, "special!char@test.com", UserStatus.ACTIVE, null);
        when(userRepository.searchForRoleAssignmentByText(eq("%special!!char%"), any()))
            .thenReturn(new PageImpl<>(List.of(user)));

        Page<UserSearchResponse> result = service.searchUsers("special!char", PageRequest.of(0, 20));

        assertEquals(1, result.getTotalElements());
    }

    @Test
    void searchUsers_numericInput_usesExactId() {
        UserEntity user = mockUser(1L, "user@test.com", UserStatus.ACTIVE, null);
        when(userRepository.searchForRoleAssignmentById(eq(123L), any()))
            .thenReturn(new PageImpl<>(List.of(user)));

        Page<UserSearchResponse> result = service.searchUsers("123", PageRequest.of(0, 20));

        assertEquals(1, result.getTotalElements());
    }

    @Test
    void searchUsers_returnsEmptyWhenNoMatch() {
        when(userRepository.searchForRoleAssignmentByText(any(), any()))
            .thenReturn(Page.empty());

        Page<UserSearchResponse> result = service.searchUsers("nonexistent", PageRequest.of(0, 20));

        assertTrue(result.isEmpty());
    }

    @Test
    void searchUsers_nullQuery_returnsAll() {
        UserEntity user = mockUser(1L, "a@b.com", UserStatus.ACTIVE, null);
        when(userRepository.findAllAssignableUsers(any()))
            .thenReturn(new PageImpl<>(List.of(user)));

        Page<UserSearchResponse> result = service.searchUsers(null, PageRequest.of(0, 20));

        assertEquals(1, result.getTotalElements());
    }

    @Test
    void searchUsers_blankQuery_returnsAll() {
        UserEntity user = mockUser(1L, "blank@test.com", UserStatus.ACTIVE, null);
        when(userRepository.findAllAssignableUsers(any()))
            .thenReturn(new PageImpl<>(List.of(user)));

        Page<UserSearchResponse> result = service.searchUsers("   ", PageRequest.of(0, 20));

        assertEquals(1, result.getTotalElements());
    }
}