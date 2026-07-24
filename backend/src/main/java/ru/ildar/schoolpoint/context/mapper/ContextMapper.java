package ru.ildar.schoolpoint.context.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.ReportingPolicy;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.context.TenantContextData;
import ru.ildar.schoolpoint.context.dto.UserContextResponse;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.IGNORE)
public interface ContextMapper {

    @Mapping(target = "tenant", source = "tenant")
    @Mapping(target = "school", source = "school")
    UserContextResponse toResponse(TenantContextData tenant, SchoolContextData school);
}
