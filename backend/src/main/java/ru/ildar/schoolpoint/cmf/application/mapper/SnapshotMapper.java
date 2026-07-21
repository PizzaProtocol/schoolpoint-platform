package ru.ildar.schoolpoint.cmf.application.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.factory.Mappers;
import ru.ildar.schoolpoint.cmf.application.dto.SnapshotResponse;
import ru.ildar.schoolpoint.cmf.domain.model.ContentSnapshot;

@Mapper(componentModel = "spring")
public interface SnapshotMapper {

    SnapshotMapper INSTANCE = Mappers.getMapper(SnapshotMapper.class);

    SnapshotResponse toResponse(ContentSnapshot snapshot);
}
