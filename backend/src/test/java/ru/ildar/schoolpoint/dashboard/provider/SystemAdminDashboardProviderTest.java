package ru.ildar.schoolpoint.dashboard.provider;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.dashboard.dto.DashboardStatisticsResponse;
import ru.ildar.schoolpoint.organization.domain.repository.OrganizationRepository;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SystemAdminDashboardProviderTest {

    private UserRepository userRepository;
    private OrganizationRepository organizationRepository;
    private SystemAdminDashboardProvider provider;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        organizationRepository = mock(OrganizationRepository.class);
        provider = new SystemAdminDashboardProvider(userRepository, organizationRepository);
    }

    @Test
    void getRoleCode_returnsSystemAdmin() {
        assertEquals(RoleCode.SYSTEM_ADMIN, provider.getRoleCode());
    }

    @Test
    void getStatistics_returnsCorrectValues() {
        when(userRepository.countByStatusNot(UserStatus.DELETED)).thenReturn(1250L);
        when(userRepository.countByStatus(UserStatus.ACTIVE)).thenReturn(875L);
        when(organizationRepository.count()).thenReturn(42L);
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.SYSTEM_ADMIN, UserStatus.DELETED)).thenReturn(5L);
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.ADMINISTRATOR, UserStatus.DELETED)).thenReturn(15L);
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.TEACHER, UserStatus.DELETED)).thenReturn(310L);
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.STUDENT, UserStatus.DELETED)).thenReturn(780L);
        when(userRepository.countByRoleCodeAndStatusNot(RoleCode.PARENT, UserStatus.DELETED)).thenReturn(160L);

        DashboardStatisticsResponse response = provider.getStatistics();

        assertEquals(1250, response.totalUsers());
        assertEquals(875, response.activeUsers());
        assertEquals(42, response.totalSchools());
        assertEquals(5, response.totalSystemAdmins());
        assertEquals(15, response.totalAdministrators());
        assertEquals(310, response.totalTeachers());
        assertEquals(780, response.totalStudents());
        assertEquals(160, response.totalParents());
    }

    @Test
    void getStatistics_returnsZeroWhenDatabaseEmpty() {
        when(userRepository.countByStatusNot(UserStatus.DELETED)).thenReturn(0L);
        when(userRepository.countByStatus(UserStatus.ACTIVE)).thenReturn(0L);
        when(organizationRepository.count()).thenReturn(0L);
        when(userRepository.countByRoleCodeAndStatusNot(any(), eq(UserStatus.DELETED))).thenReturn(0L);

        DashboardStatisticsResponse response = provider.getStatistics();

        assertEquals(0, response.totalUsers());
        assertEquals(0, response.activeUsers());
        assertEquals(0, response.totalSchools());
        assertEquals(0, response.totalSystemAdmins());
        assertEquals(0, response.totalAdministrators());
        assertEquals(0, response.totalTeachers());
        assertEquals(0, response.totalStudents());
        assertEquals(0, response.totalParents());
    }

    @Test
    void getStatistics_usesCountNotFindAll() {
        provider.getStatistics();

        verify(userRepository, never()).findAll();
        verify(organizationRepository, never()).findById(any(java.util.UUID.class));
    }
}
