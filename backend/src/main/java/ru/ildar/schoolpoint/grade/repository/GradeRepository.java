package ru.ildar.schoolpoint.grade.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import ru.ildar.schoolpoint.grade.dto.GradeAccessBaseData;
import ru.ildar.schoolpoint.grade.entity.GradeEntity;
import ru.ildar.schoolpoint.grade.entity.GradeCategory;

import java.time.LocalDate;
import java.util.Optional;
import java.util.Set;

public interface GradeRepository extends JpaRepository<GradeEntity, Long>,
        JpaSpecificationExecutor<GradeEntity> {

    boolean existsByStudentIdAndCourseIdAndLessonDateAndCategory(
            Long studentId, Long courseId, LocalDate lessonDate, GradeCategory category);

    @Query("""
            SELECT new ru.ildar.schoolpoint.grade.projection.GradeProjectionImpl(
                g.id, g.student.user.id, g.course.id, g.createdBy.id,
                g.gradeValue.gradeValue, g.comment, g.status,
                g.lessonDate, g.description, g.category
            )
            FROM GradeEntity g
            """)
    Page<ru.ildar.schoolpoint.grade.projection.GradeProjection> findAllProjectionsForAdmin(Pageable pageable);

    @Query("""
            SELECT new ru.ildar.schoolpoint.grade.projection.GradeProjectionImpl(
                g.id, g.student.user.id, g.course.id, g.createdBy.id,
                g.gradeValue.gradeValue, g.comment, g.status,
                g.lessonDate, g.description, g.category
            )
            FROM GradeEntity g
            WHERE g.course.teacher.id = :teacherUserId
            """)
    Page<ru.ildar.schoolpoint.grade.projection.GradeProjection> findProjectionsByTeacherUserId(Long teacherUserId, Pageable pageable);

    @Query("""
            SELECT new ru.ildar.schoolpoint.grade.projection.GradeProjectionImpl(
                g.id, g.student.user.id, g.course.id, g.createdBy.id,
                g.gradeValue.gradeValue, g.comment, g.status,
                g.lessonDate, g.description, g.category
            )
            FROM GradeEntity g
            WHERE g.student.user.id = :studentUserId
            """)
    Page<ru.ildar.schoolpoint.grade.projection.GradeProjection> findProjectionsByStudentUserId(Long studentUserId, Pageable pageable);

    @Query("""
            SELECT new ru.ildar.schoolpoint.grade.projection.GradeProjectionImpl(
                g.id, g.student.user.id, g.course.id, g.createdBy.id,
                g.gradeValue.gradeValue, g.comment, g.status,
                g.lessonDate, g.description, g.category
            )
            FROM GradeEntity g
            WHERE g.student.user.id IN (
                SELECT pp.studentProfile.user.id FROM ParentStudentEntity pp
                WHERE pp.parentProfile.user.id = :parentUserId
            )
            """)
    Page<ru.ildar.schoolpoint.grade.projection.GradeProjection> findProjectionsByParentUserId(Long parentUserId, Pageable pageable);

    @Query("""
            SELECT new ru.ildar.schoolpoint.grade.projection.GradeProjectionImpl(
                g.id, g.student.user.id, g.course.id, g.createdBy.id,
                g.gradeValue.gradeValue, g.comment, g.status,
                g.lessonDate, g.description, g.category
            )
            FROM GradeEntity g
            WHERE g.id = :id
            """)
    Optional<ru.ildar.schoolpoint.grade.projection.GradeProjection> findProjectionById(Long id);

    @Query("""
            SELECT new ru.ildar.schoolpoint.grade.dto.GradeAccessBaseData(
                g.student.user.id, g.course.teacher.id
            )
            FROM GradeEntity g
            WHERE g.id = :gradeId
            """)
    Optional<GradeAccessBaseData> findAccessBaseDataByGradeId(Long gradeId);

    @Query("""
            SELECT pp.parentProfile.user.id
            FROM GradeEntity g
            JOIN ParentStudentEntity pp ON pp.studentProfile.user.id = g.student.user.id
            WHERE g.id = :gradeId
            """)
    Set<Long> findParentUserIdsByGradeId(Long gradeId);

    @Query("SELECT g FROM GradeEntity g " +
           "LEFT JOIN FETCH g.course " +
           "LEFT JOIN FETCH g.student " +
           "LEFT JOIN FETCH g.createdBy " +
           "LEFT JOIN FETCH g.gradeValue " +
           "WHERE g.id = :id")
    Optional<GradeEntity> findWithDetailsById(Long id);
}
