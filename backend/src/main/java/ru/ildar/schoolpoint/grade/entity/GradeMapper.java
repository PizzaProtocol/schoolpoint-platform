package ru.ildar.schoolpoint.grade.entity;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.grade.dto.GradeResponse;
import ru.ildar.schoolpoint.grade.projection.GradeProjection;

@Component
public class GradeMapper {

    public GradeResponse toResponse(GradeProjection projection) {
        return new GradeResponse(
                projection.getId(),
                projection.getStudentUserId(),
                projection.getCourseId(),
                projection.getCreatedById(),
                projection.getNumericGradeValue(),
                projection.getComment(),
                projection.getStatus(),
                projection.getLessonDate(),
                projection.getDescription(),
                projection.getCategory()
        );
    }

    public GradeResponse toResponse(GradeEntity entity) {
        return new GradeResponse(
                entity.getId(),
                entity.getStudent().getUser().getId(),
                entity.getCourse().getId(),
                entity.getCreatedBy().getId(),
                entity.getGradeValue().getGradeValue(),
                entity.getComment(),
                entity.getStatus(),
                entity.getLessonDate(),
                entity.getDescription(),
                entity.getCategory()
        );
    }
}