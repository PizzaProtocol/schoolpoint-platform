package ru.ildar.schoolpoint.context.dto;

import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.context.TenantContextData;

public record UserContextResponse(
    TenantContextData tenant,
    SchoolContextData school
) {
}
