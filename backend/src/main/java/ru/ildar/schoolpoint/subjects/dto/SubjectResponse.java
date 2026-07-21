package ru.ildar.schoolpoint.subjects.dto;

public record SubjectResponse(
    Long id,
    String name,
    Long typeId,
    String typeCode,
    String typeName,
    Long learningAreaId,
    String learningAreaName,
    Integer sortOrder,
    Boolean active
) {}
