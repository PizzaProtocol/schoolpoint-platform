package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.util.UUID;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class HomeworkItemCreateRequest {

    @NotBlank(message = "Type must not be blank")
    @Size(max = 20, message = "Type must not exceed 20 characters")
    private String type;

    private Long exerciseId;

    private UUID testId;
}
