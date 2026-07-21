package ru.ildar.schoolpoint.grade.projection;

import ru.ildar.schoolpoint.grade.entity.GradeCategory;
import ru.ildar.schoolpoint.grade.entity.GradeStatus;

import java.time.LocalDate;

/**
 * JPQL DTO projection implementation for Grade data.
 * 
 * <p>This class is instantiated by JPA via constructor expression in JPQL queries.
 * It provides a lightweight, read-only view of grade data without loading
 * the full aggregate graph.
 * 
 * <p><b>Benefits:</b>
 * <ul>
 *   <li>No entity instantiation - pure data transfer</li>
 *   <li>No lazy loading issues - all data is eagerly fetched in the query</li>
 *   <li>Clear separation between read and write models</li>
 *   <li>Mapper works with projections, not aggregates</li>
 * </ul>
 */
public class GradeProjectionImpl implements GradeProjection {
    
    private final Long id;
    private final Long studentUserId;
    private final Long courseId;
    private final Long createdById;
    private final Integer numericGradeValue;
    private final String comment;
    private final GradeStatus status;
    private final LocalDate lessonDate;
    private final String description;
    private final GradeCategory category;

    public GradeProjectionImpl(Long id, Long studentUserId, Long courseId, Long createdById,
                               Integer numericGradeValue, String comment, GradeStatus status,
                               LocalDate lessonDate, String description, GradeCategory category) {
        this.id = id;
        this.studentUserId = studentUserId;
        this.courseId = courseId;
        this.createdById = createdById;
        this.numericGradeValue = numericGradeValue;
        this.comment = comment;
        this.status = status;
        this.lessonDate = lessonDate;
        this.description = description;
        this.category = category;
    }

    @Override
    public Long getId() {
        return id;
    }

    @Override
    public Long getStudentUserId() {
        return studentUserId;
    }

    @Override
    public Long getCourseId() {
        return courseId;
    }

    @Override
    public Long getCreatedById() {
        return createdById;
    }

    @Override
    public Integer getNumericGradeValue() {
        return numericGradeValue;
    }

    @Override
    public String getComment() {
        return comment;
    }

    @Override
    public GradeStatus getStatus() {
        return status;
    }

    @Override
    public LocalDate getLessonDate() {
        return lessonDate;
    }

    @Override
    public String getDescription() {
        return description;
    }

    @Override
    public GradeCategory getCategory() {
        return category;
    }
}