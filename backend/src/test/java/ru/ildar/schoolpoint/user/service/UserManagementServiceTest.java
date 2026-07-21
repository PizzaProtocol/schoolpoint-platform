package ru.ildar.schoolpoint.user.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.user.dto.response.UserDetailsResponse;
import ru.ildar.schoolpoint.user.dto.response.UserListItemResponse;
import ru.ildar.schoolpoint.user.dto.response.UserStatisticsResponse;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;
import ru.ildar.schoolpoint.user.mapper.UserMapper;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class UserManagementServiceTest {

    private UserRepository userRepository;
    private UserMapper userMapper;
    private ru.ildar.schoolpoint.audit.dsl.Audit audit;
    private UserManagementService service;
    private UserEntity user;
    private RoleEntity roleStudent;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        audit = mock(ru.ildar.schoolpoint.audit.dsl.Audit.class);
        userMapper = mock(UserMapper.class);
        service = new UserManagementService(userRepository, audit, userMapper);

        roleStudent = createRole("STUDENT");
        user = UserTestBuilder.aUser().withId(1L).build();
        user.setRole(roleStudent);

        when(userMapper.toListItem(any())).thenAnswer(invocation -> {
            UserEntity u = invocation.getArgument(0);
            return new UserListItemResponse(
                u.getId(), u.getEmail(), u.getDisplayName(), u.getUsername(),
                u.getRole().getCode(), u.getStatus(), u.getCreatedAt(), u.getLastLoginAt(),
                u.isMustChangePassword(), u.getFirstName(), u.getLastName(), u.getUpdatedAt()
            );
        });
        when(userMapper.toDetails(any())).thenAnswer(invocation -> {
            UserEntity u = invocation.getArgument(0);
            return new UserDetailsResponse(
                u.getId(), u.getEmail(), u.getDisplayName(), u.getUsername(),
                u.getRole().getCode(), u.getStatus(), u.isEmailVerified(), u.getEmailVerifiedAt(),
                u.isMustChangePassword(), u.getCreatedAt(), u.getUpdatedAt(), u.getLastLoginAt(),
                u.getFirstName(), u.getLastName()
            );
        });
    }

    @Test
    void getUsers_returnsPage() {
        when(userRepository.findUsers(any(), any(), any(), any()))
            .thenReturn(new PageImpl<>(List.of(user)));

        Page<UserListItemResponse> result = service.getUsers(PageRequest.of(0, 20), null, null, null);

        assertEquals(1, result.getContent().size());
        assertEquals(1L, result.getContent().get(0).id());
        assertEquals(RoleCode.STUDENT, result.getContent().get(0).role());
    }

    @Test
    void getUsers_passesSearchRoleStatusFilters() {
        when(userRepository.findUsers(eq("%test@%"), eq(RoleCode.TEACHER), eq(UserStatus.ACTIVE), any()))
            .thenReturn(new PageImpl<>(List.of()));

        service.getUsers(PageRequest.of(0, 20), "test@", RoleCode.TEACHER, "ACTIVE");

        verify(userRepository).findUsers("%test@%", RoleCode.TEACHER, UserStatus.ACTIVE, PageRequest.of(0, 20));
    }

    @Test
    void getUsers_invalidStatusFilter_throwsException() {
        assertThrows(ru.ildar.schoolpoint.common.exception.BusinessException.class,
            () -> service.getUsers(PageRequest.of(0, 20), null, null, "INVALID_STATUS"));

        verify(userRepository, never()).findUsers(any(), any(), any(), any());
    }

    @Test
    void getUsers_deletedStatusFilter_throwsException() {
        assertThrows(ru.ildar.schoolpoint.common.exception.BusinessException.class,
            () -> service.getUsers(PageRequest.of(0, 20), null, null, "DELETED"));

        verify(userRepository, never()).findUsers(any(), any(), any(), any());
    }

    @Test
    void getUserById_returnsDetails() {
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(user));

        UserDetailsResponse result = service.getUserById(1L);

        assertEquals(1L, result.id());
        assertEquals(RoleCode.STUDENT, result.role());
    }

    @Test
    void getUserById_throwsWhenNotFound() {
        when(userRepository.findByIdWithRole(999L)).thenReturn(Optional.empty());

        assertThrows(NotFoundException.class, () -> service.getUserById(999L));
    }

    @Test
    void getStatistics_aggregatesAllCounts() {
        when(userRepository.countByStatusNot(UserStatus.DELETED)).thenReturn(100L);
        when(userRepository.countByStatus(UserStatus.ACTIVE)).thenReturn(80L);
        when(userRepository.countByStatus(UserStatus.BLOCKED)).thenReturn(10L);
        when(userRepository.countUsersByRoleCodes(anyList(), eq(UserStatus.DELETED))).thenReturn(4L);
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.TEACHER, UserStatus.DELETED)).thenReturn(30L);
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.STUDENT, UserStatus.DELETED)).thenReturn(50L);
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.PARENT, UserStatus.DELETED)).thenReturn(10L);

        UserStatisticsResponse stats = service.getStatistics();

        assertEquals(100, stats.totalUsers());
        assertEquals(80, stats.activeUsers());
        assertEquals(10, stats.blockedUsers());
        assertEquals(4, stats.administrators());
        assertEquals(30, stats.teachers());
        assertEquals(50, stats.students());
        assertEquals(10, stats.parents());
    }

    private static RoleEntity createRole(String code) {
        RoleCode roleCode = RoleCode.valueOf(code);
        return RoleEntity.builder()
            .code(roleCode)
            .build();
    }
}
