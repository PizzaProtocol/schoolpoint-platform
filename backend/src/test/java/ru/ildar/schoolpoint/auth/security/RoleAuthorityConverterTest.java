package ru.ildar.schoolpoint.auth.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.authorization.permission.service.PermissionService;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserTestBuilder;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RoleAuthorityConverterTest {

    @Mock private PermissionService permissionService;

    private RoleAuthorityConverter converter;

    @BeforeEach
    void setUp() {
        converter = new RoleAuthorityConverter(permissionService);
    }

    @Test
    void systemAdmin_getsAllActivePermissionCodesAsAuthorities() {
        UserEntity user = UserTestBuilder.aUser().withId(1L)
            .withRole(RoleEntity.builder().id(2L).code(RoleCode.SYSTEM_ADMIN).build())
            .build();

        when(permissionService.resolveEffectivePermissions(user))
            .thenReturn(Set.of("USER_VIEW", "AUDIT_VIEW", "USER_EDIT"));

        var authorities = converter.toAuthorities(user);

        assertEquals(3, authorities.size());
        assertTrue(authorities.stream().anyMatch(a -> a.getAuthority().equals("USER_VIEW")));
        assertTrue(authorities.stream().anyMatch(a -> a.getAuthority().equals("AUDIT_VIEW")));
        assertTrue(authorities.stream().anyMatch(a -> a.getAuthority().equals("USER_EDIT")));
    }

    @Test
    void teacher_getsOnlyRolePermissionsAsAuthorities() {
        UserEntity user = UserTestBuilder.aUser().withId(1L)
            .withRole(RoleEntity.builder().id(2L).code(RoleCode.TEACHER).build())
            .build();

        when(permissionService.resolveEffectivePermissions(user))
            .thenReturn(Set.of("STUDENT_GRADE_VIEW", "STUDENT_GRADE_CREATE"));

        var authorities = converter.toAuthorities(user);

        assertEquals(2, authorities.size());
        assertTrue(authorities.stream().anyMatch(a -> a.getAuthority().equals("STUDENT_GRADE_VIEW")));
    }

    @Test
    void userWithoutRole_returnsEmptyAuthorities() {
        UserEntity user = UserTestBuilder.aUser().withId(1L).build();

        var authorities = converter.toAuthorities(user);

        assertTrue(authorities.isEmpty());
    }

    @Test
    void nullUser_returnsEmptyAuthorities() {
        var authorities = converter.toAuthorities(null);
        assertTrue(authorities.isEmpty());
    }

    @Test
    void authoritiesAreSortedDeterministically() {
        UserEntity user = UserTestBuilder.aUser().withId(1L)
            .withRole(RoleEntity.builder().id(2L).code(RoleCode.ADMINISTRATOR).build())
            .build();

        when(permissionService.resolveEffectivePermissions(user))
            .thenReturn(Set.of("C_VIEW", "A_VIEW", "B_VIEW"));

        var authorities = converter.toAuthorities(user);
        var codes = authorities.stream().map(a -> a.getAuthority()).toList();

        assertEquals(java.util.List.of("A_VIEW", "B_VIEW", "C_VIEW"), codes);
    }
}
