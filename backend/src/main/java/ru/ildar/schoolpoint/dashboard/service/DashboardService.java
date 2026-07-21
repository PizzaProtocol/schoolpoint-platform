package ru.ildar.schoolpoint.dashboard.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.provider.CurrentUserProvider;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.dashboard.dto.DashboardStatisticsResponse;
import ru.ildar.schoolpoint.dashboard.provider.DashboardProvider;

import java.util.EnumMap;
import java.util.List;

@Service
@Transactional(readOnly = true)
public class DashboardService {

    private final EnumMap<RoleCode, DashboardProvider> providerMap;
    private final CurrentUserProvider currentUserProvider;

    public DashboardService(List<DashboardProvider> providers,
                            CurrentUserProvider currentUserProvider) {
        this.providerMap = new EnumMap<>(RoleCode.class);
        for (var provider : providers) {
            var role = provider.getRoleCode();
            var existing = providerMap.put(role, provider);
            if (existing != null) {
                throw new IllegalStateException(
                    "Duplicate DashboardProvider for role " + role);
            }
        }
        this.currentUserProvider = currentUserProvider;
    }

    public DashboardStatisticsResponse getStatistics() {
        var role = currentUserProvider.getCurrentRole();
        var provider = providerMap.get(role);
        if (provider == null) {
            throw new IllegalStateException(
                "No DashboardProvider registered for role " + role);
        }
        return provider.getStatistics();
    }
}
