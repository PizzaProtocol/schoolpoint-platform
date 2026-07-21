package ru.ildar.schoolpoint.user.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_DEFAULT)
public record UserStatisticsResponse(
    long totalUsers,
    long activeUsers,
    long blockedUsers,
    long deletedUsers,
    long administrators,
    long contentManagers,
    long teachers,
    long students,
    long parents
) {
}
