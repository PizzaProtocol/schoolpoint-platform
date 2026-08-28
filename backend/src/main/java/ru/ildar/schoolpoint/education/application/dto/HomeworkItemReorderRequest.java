package ru.ildar.schoolpoint.education.application.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.util.List;

@Getter
@NoArgsConstructor
@AllArgsConstructor
public class HomeworkItemReorderRequest {

    @Valid
    @NotEmpty(message = "items must not be empty")
    List<ReorderItemRequest> items;
}
