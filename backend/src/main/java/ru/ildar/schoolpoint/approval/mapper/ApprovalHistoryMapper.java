package ru.ildar.schoolpoint.approval.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.ReportingPolicy;
import ru.ildar.schoolpoint.approval.dto.ApprovalHistoryResponse;
import ru.ildar.schoolpoint.approval.entity.ApprovalHistoryEntity;

import java.util.List;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface ApprovalHistoryMapper {

    ApprovalHistoryResponse toResponse(ApprovalHistoryEntity entity);

    List<ApprovalHistoryResponse> toResponseList(List<ApprovalHistoryEntity> entities);
}
