package ru.ildar.schoolpoint.content.context.dto;

import ru.ildar.schoolpoint.education.domain.model.ProgramStatus;

/**
 * Программа в составе рабочего контекста Content Studio.
 *
 * @param status бизнес-статус программы (DRAFT/PUBLISHED/ARCHIVED),
 *               необходим UI для включения Read Only режима
 *               (ADR-014 Copy-on-Write: опубликованная программа доступна только для просмотра)
 */
public record ProgramContextResponse(
        Long id,
        String name,
        Long educationSystemId,
        Boolean isArchived,
        ProgramStatus status
) {
}
