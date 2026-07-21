package ru.ildar.schoolpoint.dictionary.subjecttype.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;
import org.mapstruct.factory.Mappers;
import ru.ildar.schoolpoint.dictionary.subjecttype.dto.SubjectTypeCreateRequest;
import ru.ildar.schoolpoint.dictionary.subjecttype.dto.SubjectTypeResponse;
import ru.ildar.schoolpoint.dictionary.subjecttype.dto.SubjectTypeUpdateRequest;
import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;

@Mapper(componentModel = "spring")
public interface SubjectTypeMapper {

    SubjectTypeMapper INSTANCE = Mappers.getMapper(SubjectTypeMapper.class);

    @Mapping(target = "id", ignore = true)
    @Mapping(target = "code", ignore = true)
    @Mapping(target = "nameKey", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    @Mapping(target = "createdBy", ignore = true)
    @Mapping(target = "updatedBy", ignore = true)
    @Mapping(target = "version", ignore = true)
    @Mapping(target = "deletedAt", ignore = true)
    @Mapping(target = "isDeleted", ignore = true)
    SubjectTypeEntity toEntity(SubjectTypeCreateRequest request);

    SubjectTypeResponse toResponse(SubjectTypeEntity entity);

    @Mapping(target = "id", ignore = true)
    @Mapping(target = "code", ignore = true)
    @Mapping(target = "nameKey", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    @Mapping(target = "createdBy", ignore = true)
    @Mapping(target = "updatedBy", ignore = true)
    @Mapping(target = "version", ignore = true)
    @Mapping(target = "deletedAt", ignore = true)
    @Mapping(target = "isActive", ignore = true)
    void updateEntity(SubjectTypeUpdateRequest request, @MappingTarget SubjectTypeEntity entity);
}
