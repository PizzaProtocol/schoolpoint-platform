package ru.ildar.schoolpoint.grade.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import ru.ildar.schoolpoint.grade.entity.GradeCategory;

import java.time.LocalDate;

/**
 * DTO for partial update of a grade.
 *
 * <p>All fields are optional. A {@code null} value means the field should NOT be changed.</p>
 *
 * <p><strong>Domain Model:</strong> The {@code gradeValueId} references
 * {@link ru.ildar.schoolpoint.dictionary.gradevalue.entity.GradeValueEntity},
 * NOT a primitive numeric value. The grade value is resolved via the GradeValueEntity
 * which belongs to a GradeScaleEntity, supporting dynamic grading scales.</p>
 */
public record UpdateGradeRequest(
        /**
         * The ID of the grade value definition (references {@link ru.ildar.schoolpoint.dictionary.gradevalue.entity.GradeValueEntity#id}).
         * If {@code null}, the grade value is not changed.
         */
        @Positive
        @JsonProperty("gradeValueId")
        Long gradeValueId,

        /**
         * Optional extended comment about the grade.
         * Limited to 1000 characters to match database column constraint.
         * If {@code null}, the comment is not changed.
         *
         * @see ru.ildar.schoolpoint.grade.entity.GradeEntity#comment
         */
        @Size(max = 1000)
        String comment,

        /**
         * Optional brief description of the grade (max 255 characters).
         * If {@code null}, the description is not changed.
         */
        @Size(max = 255)
        String description,

        /**
         * The category of the grade (e.g., CLASSWORK, HOMEWORK, TEST).
         * If {@code null}, the category is not changed.
         */
        GradeCategory category,

        /**
         * The date of the lesson/assessment.
         * If {@code null}, the date is not changed.
         */
        LocalDate lessonDate
) {
}