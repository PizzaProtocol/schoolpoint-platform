package ru.ildar.schoolpoint.media.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import ru.ildar.schoolpoint.education.application.dto.admin.DocumentType;

import java.util.List;
import java.util.UUID;

public record BulkSoftDeleteRequest(
    @NotEmpty(message = "Список целей для удаления не может быть пустым")
    @Valid
    List<DocumentTargetDto> targets,

    @NotNull(message = "Причина удаления обязательна")
    String reason
) {
    public record DocumentTargetDto(
        @NotNull(message = "Тип документа обязателен")
        DocumentType type,

        @NotNull(message = "ID документа обязателен")
        UUID id
    ) {}
}
