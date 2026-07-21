package ru.ildar.schoolpoint.dashboard.dto;

public record DashboardStatisticsResponse(
    long totalUsers,
    long activeUsers,
    long totalSchools,
    long totalSystemAdmins,
    long totalAdministrators,
    long totalContentManagers,
    long totalTeachers,
    long totalStudents,
    long totalParents,
    long activeCourses
) {}
