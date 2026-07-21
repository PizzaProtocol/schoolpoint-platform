package ru.ildar.schoolpoint.authorization.security.service;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionService;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PermissionResolverTest {

    @Mock private UserRepository userRepository;
    @Mock private PermissionService permissionService;

    private PermissionResolver resolver;

    @BeforeEach
    void setUp() {
        resolver = new PermissionResolver(userRepository, permissionService);
    }

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    private void authAs(Long userId) {
        var currentUser = new CurrentUser(userId, "u", false);
        var auth = new UsernamePasswordAuthenticationToken(
            currentUser, null, List.of(new SimpleGrantedAuthority("DUMMY")));
        SecurityContextHolder.getContext().setAuthentication(auth);
    }

    private UserEntity userWithRole(RoleCode code) {
        return UserTestBuilder.aUser().withId(1L)
            .withRole(RoleEntity.builder().id(2L).code(code).build()).build();
    }

    @Test
    void noAuth_returnsFalse() {
        assertFalse(resolver.hasPermission("USER_VIEW"));
    }

    @Test
    void notCurrentUserPrincipal_returnsFalse() {
        var auth = new UsernamePasswordAuthenticationToken("not-a-current-user", null, List.of());
        SecurityContextHolder.getContext().setAuthentication(auth);
        assertFalse(resolver.hasPermission("USER_VIEW"));
    }

    @Test
    void userNotFound_returnsFalse() {
        authAs(1L);
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.empty());
        assertFalse(resolver.hasPermission("USER_VIEW"));
    }

    @Test
    void systemAdmin_returnsAllActivePermissions() {
        authAs(1L);
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(userWithRole(RoleCode.SYSTEM_ADMIN)));
        when(permissionService.loadAllActivePermissionCodes())
            .thenReturn(Set.of("USER_VIEW", "USER_EDIT", "AUDIT_VIEW"));

        assertTrue(resolver.hasPermission("USER_VIEW"));
        assertTrue(resolver.hasPermission("AUDIT_VIEW"));
        assertTrue(resolver.hasAnyPermission("NON_EXISTENT", "USER_EDIT"));
        assertFalse(resolver.hasPermission("NON_EXISTENT"));
    }

    @Test
    void nonSystemAdmin_usesEffectivePermissions() {
        authAs(1L);
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(userWithRole(RoleCode.TEACHER)));
        when(permissionService.resolveEffectivePermissions(org.mockito.ArgumentMatchers.any()))
            .thenReturn(Set.of("STUDENT_GRADE_VIEW"));

        assertTrue(resolver.hasPermission("STUDENT_GRADE_VIEW"));
        assertFalse(resolver.hasPermission("AUDIT_VIEW"));
    }

    @Test
    void hasAnyPermission_returnsTrueOnFirstMatch() {
        authAs(1L);
        when(userRepository.findByIdWithRole(1L)).thenReturn(Optional.of(userWithRole(RoleCode.TEACHER)));
        when(permissionService.resolveEffectivePermissions(org.mockito.ArgumentMatchers.any()))
            .thenReturn(Set.of("A", "B"));

        assertTrue(resolver.hasAnyPermission("Z", "A"));
        assertFalse(resolver.hasAnyPermission("Z", "Y"));
    }

    @Test
    void getAuthorityStrings_isEmptyWhenNoAuth() {
        assertTrue(resolver.getAuthorityStrings().isEmpty());
    }
}
