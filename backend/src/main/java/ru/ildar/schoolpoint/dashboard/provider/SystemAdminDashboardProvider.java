package ru.ildar.schoolpoint.dashboard.provider;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.dashboard.dto.DashboardStatisticsResponse;
import ru.ildar.schoolpoint.organization.domain.repository.OrganizationRepository;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;

@Component
@Transactional(readOnly = true)
public class SystemAdminDashboardProvider implements DashboardProvider {

    private final UserRepository userRepository;
    private final OrganizationRepository organizationRepository;

    public SystemAdminDashboardProvider(UserRepository userRepository,
                                        OrganizationRepository organizationRepository) {
        this.userRepository = userRepository;
        this.organizationRepository = organizationRepository;
    }

    @Override
    public RoleCode getRoleCode() {
        return RoleCode.SYSTEM_ADMIN;
    }

    @Override
    public DashboardStatisticsResponse getStatistics() {
        long totalUsers = userRepository.countByStatusNot(UserStatus.DELETED);
        long activeUsers = userRepository.countByStatus(UserStatus.ACTIVE);
        long totalSchools = organizationRepository.count();
        long totalSystemAdmins = userRepository.countByRoleCodeAndStatusNot(
            RoleCode.SYSTEM_ADMIN, UserStatus.DELETED);
        long totalAdministrators = userRepository.countByRoleCodeAndStatusNot(
            RoleCode.ADMINISTRATOR, UserStatus.DELETED);
        long totalContentManagers = userRepository.countByRoleCodeAndStatusNot(
            RoleCode.CONTENT_MANAGER, UserStatus.DELETED);
        long totalTeachers = userRepository.countByRoleCodeAndStatusNot(RoleCode.TEACHER, UserStatus.DELETED);
        long totalStudents = userRepository.countByRoleCodeAndStatusNot(RoleCode.STUDENT, UserStatus.DELETED);
        long totalParents = userRepository.countByRoleCodeAndStatusNot(RoleCode.PARENT, UserStatus.DELETED);

        return new DashboardStatisticsResponse(
            totalUsers, activeUsers, totalSchools,
            totalSystemAdmins, totalAdministrators, totalContentManagers,
            totalTeachers, totalStudents, totalParents,
            0L
        );
    }
}
