package ru.ildar.schoolpoint.dictionary.subject.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.factory.Mappers;
import ru.ildar.schoolpoint.dictionary.subject.dto.SubjectCreateRequest;
import ru.ildar.schoolpoint.dictionary.subject.dto.SubjectResponse;
import ru.ildar.schoolpoint.dictionary.subject.dto.SubjectUpdateRequest;
import ru.ildar.schoolpoint.dictionary.subject.entity.SubjectEntity;

@Mapper(componentModel = "spring")
public interface SubjectMapper {

    SubjectMapper INSTANCE = Mappers.getMapper(SubjectMapper.class);

    @Mapping(target = "id", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    @Mapping(target = "createdBy", ignore = true)
    @Mapping(target = "updatedBy", ignore = true)
    @Mapping(target = "version", ignore = true)
    @Mapping(target = "deletedAt", ignore = true)
    @Mapping(target = "isDeleted", ignore = true)
    @Mapping(target = "subjectType", ignore = true)
    @Mapping(target = "learningArea", ignore = true)
    @Mapping(target = "isActive", ignore = true)
    SubjectEntity toEntity(SubjectCreateRequest request);

    @Mapping(source = "subjectType.id", target = "subjectTypeId")
    @Mapping(source = "subjectType.name", target = "subjectTypeName")
    @Mapping(source = "learningArea.id", target = "learningAreaId")
    @Mapping(source = "learningArea.name", target = "learningAreaName")
    SubjectResponse toResponse(SubjectEntity entity);

    @Mapping(target = "id", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    @Mapping(target = "createdBy", ignore = true)
    @Mapping(target = "updatedBy", ignore = true)
    @Mapping(target = "version", ignore = true)
    @Mapping(target = "deletedAt", ignore = true)
    @Mapping(target = "isDeleted", ignore = true)
    @Mapping(target = "subjectType", ignore = true)
    @Mapping(target = "learningArea", ignore = true)
    @Mapping(target = "isActive", ignore = true)
    void updateEntity(SubjectUpdateRequest request, @MappingTarget SubjectEntity entity);
}
