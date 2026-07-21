package ru.ildar.schoolpoint.dashboard.provider;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.provider.CurrentUserProvider;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.dashboard.dto.DashboardStatisticsResponse;
import ru.ildar.schoolpoint.organization.domain.repository.OrganizationRepository;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;

@Component
@Transactional(readOnly = true)
public class AdministratorDashboardProvider implements DashboardProvider {

    private final UserRepository userRepository;
    private final OrganizationRepository organizationRepository;
    private final CurrentUserProvider currentUserProvider;

    public AdministratorDashboardProvider(UserRepository userRepository,
                                          OrganizationRepository organizationRepository,
                                          CurrentUserProvider currentUserProvider) {
        this.userRepository = userRepository;
        this.organizationRepository = organizationRepository;
        this.currentUserProvider = currentUserProvider;
    }

    @Override
    public RoleCode getRoleCode() {
        return RoleCode.ADMINISTRATOR;
    }

    @Override
    public DashboardStatisticsResponse getStatistics() {
        var currentUser = currentUserProvider.getCurrentUser();
        long totalSchools = organizationRepository.count();
        long totalUsers = userRepository.countByStatusNot(UserStatus.DELETED);
        long activeUsers = userRepository.countByStatus(UserStatus.ACTIVE);

        return new DashboardStatisticsResponse(
            totalUsers, activeUsers, totalSchools,
            0L, 0L, 0L,
            0L, 0L, 0L,
            0L
        );
    }
}
