package ru.ildar.schoolpoint.approval.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;
import ru.ildar.schoolpoint.approval.dto.ApprovalRequestAdminResponse;
import ru.ildar.schoolpoint.approval.dto.ApprovalRequestResponse;
import ru.ildar.schoolpoint.approval.entity.ApprovalRequestEntity;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface ApprovalRequestMapper {

    ApprovalRequestResponse toResponse(ApprovalRequestEntity entity);

    ApprovalRequestAdminResponse toAdminResponse(ApprovalRequestEntity entity);
}
