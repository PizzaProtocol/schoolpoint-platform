package ru.ildar.schoolpoint.education.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;
import java.util.UUID;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class HomeworkItemResponse {

    private Long id;
    private String type;
    private Long exerciseId;
    private UUID testId;
    private Integer sortOrder;
    private String difficulty;
    private Integer points;
    private int questionCount;
    private List<String> questionTypes;
}
