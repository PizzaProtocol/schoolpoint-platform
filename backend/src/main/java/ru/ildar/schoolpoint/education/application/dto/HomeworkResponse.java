package ru.ildar.schoolpoint.education.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class HomeworkResponse {

    private Long id;
    private Long lessonId;
    private String title;
    private String description;
    private String status;
    private List<HomeworkItemResponse> items;
    private Instant createdAt;
    private Instant updatedAt;
    private Long version;
}
