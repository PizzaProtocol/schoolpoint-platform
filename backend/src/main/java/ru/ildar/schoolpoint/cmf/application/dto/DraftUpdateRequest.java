package ru.ildar.schoolpoint.cmf.application.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class DraftUpdateRequest {

    @NotBlank(message = "Content data must not be blank")
    private String contentData;
}
