package ru.ildar.schoolpoint.dashboard.provider;

import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.dashboard.dto.DashboardStatisticsResponse;

public interface DashboardProvider {

    RoleCode getRoleCode();

    DashboardStatisticsResponse getStatistics();
}
