package ru.ildar.schoolpoint.grade.spec;

import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;
import ru.ildar.schoolpoint.grade.dto.GradeFilter;
import ru.ildar.schoolpoint.grade.entity.CourseEntity;
import ru.ildar.schoolpoint.grade.entity.GradeEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.StudentProfile;
import ru.ildar.schoolpoint.user.entity.ParentProfile;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.util.ArrayList;
import java.util.List;

public class GradeSpecification {

    public static Specification<GradeEntity> withFilter(GradeFilter filter, UserEntity currentUser) {
        return (root, query, cb) -> {
            if (currentUser == null) {
                throw new IllegalStateException("User must be authenticated");
            }

            // Prevent duplicate results when multiple joins are used (be careful with pagination + @OneToMany)
            query.distinct(true);

            var predicates = new ArrayList<Predicate>();

            // Base joins for filters (INNER JOIN - Grade.student/course are @ManyToOne(optional=false))
            Join<GradeEntity, StudentProfile> studentJoin = root.join("student");
            Join<GradeEntity, CourseEntity> courseJoin = root.join("course");

            if (filter.studentId() != null) {
                predicates.add(cb.equal(studentJoin.get("id"), filter.studentId()));
            }

            if (filter.courseId() != null) {
                predicates.add(cb.equal(courseJoin.get("id"), filter.courseId()));
            }

            if (filter.status() != null) {
                predicates.add(cb.equal(root.get("status"), filter.status()));
            }

            // Role-specific joins (INNER JOIN - we require non-null match)
            if (currentUser.getRole() != null) {
                switch (currentUser.getRole().getCode()) {
                    case STUDENT -> {
                        Join<StudentProfile, UserEntity> userJoin = studentJoin.join("user");
                        predicates.add(cb.equal(userJoin.get("id"), currentUser.getId()));
                    }

                    case TEACHER -> {
                        Join<CourseEntity, UserEntity> teacherJoin = courseJoin.join("teacher");
                        predicates.add(cb.equal(teacherJoin.get("id"), currentUser.getId()));
                    }

                    case PARENT -> {
                        Join<StudentProfile, ParentProfile> parentJoin = studentJoin.join("parent", JoinType.LEFT);
                        Join<ParentProfile, UserEntity> parentUserJoin = parentJoin.join("user");
                        predicates.add(cb.equal(parentUserJoin.get("id"), currentUser.getId()));
                    }
                }
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
