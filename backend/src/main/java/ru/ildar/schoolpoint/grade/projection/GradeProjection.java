package ru.ildar.schoolpoint.grade.projection;

import ru.ildar.schoolpoint.grade.entity.GradeCategory;
import ru.ildar.schoolpoint.grade.entity.GradeStatus;

import java.time.LocalDate;

/**
 * Read-side projection for Grade data.
 * 
 * <p>This interface provides a clean separation between:
 * <ul>
 *   <li><b>Write model:</b> GradeEntity (rich domain behavior, encapsulation)</li>
 *   <li><b>Read model:</b> GradeProjection (optimized for queries, no behavior)</li>
 * </ul>
 * 
 * <p>JPQL DTO projections implement this interface, allowing the mapper
 * to work with projections instead of the aggregate root.
 * 
 * <p>This prevents the aggregate from becoming a DTO adapter and
 * maintains clean architectural boundaries.
 */
public interface GradeProjection {
    Long getId();
    Long getStudentUserId();
    Long getCourseId();
    Long getCreatedById();
    Integer getNumericGradeValue();
    String getComment();
    GradeStatus getStatus();
    LocalDate getLessonDate();
    String getDescription();
    GradeCategory getCategory();
}