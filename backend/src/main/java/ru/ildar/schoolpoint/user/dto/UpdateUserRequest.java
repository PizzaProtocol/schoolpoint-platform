package ru.ildar.schoolpoint.user.dto;

import jakarta.validation.constraints.Size;
import ru.ildar.schoolpoint.user.entity.Gender;
import ru.ildar.schoolpoint.user.identity.validation.ValidEmailIfPresent;

public record UpdateUserRequest(

    @ValidEmailIfPresent
    String email,

    @Size(min = 2, max = 50)
    String displayName,

    Gender gender,

    @Size(max = 1000)
    String avatarUrl,

    @Size(max = 255)
    String firstName,

    @Size(max = 255)
    String lastName

) {
}
