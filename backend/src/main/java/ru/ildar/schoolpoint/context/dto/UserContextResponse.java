package ru.ildar.schoolpoint.context.dto;

import ru.ildar.schoolpoint.context.SchoolContextData;

public record UserContextResponse(
    SchoolContextData school
) {
}
