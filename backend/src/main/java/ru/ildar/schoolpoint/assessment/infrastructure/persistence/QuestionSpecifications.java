package ru.ildar.schoolpoint.assessment.infrastructure.persistence;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.data.jpa.domain.Specification;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionStatus;
import ru.ildar.schoolpoint.assessment.domain.QuestionType;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.assessment.application.dto.QuestionSearchFilter;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * JPA Specifications for searching {@link QuestionEntity} by current version fields.
 *
 * <p>All filters operate on the latest version of each question (highest version_number).
 * A single INNER JOIN to {@code question_version} is used — no Cartesian product.
 *
 * <p>Required PostgreSQL indexes:
 * <ul>
 *   <li>{@code question_version(question_id, version_number DESC)} — for correlated subquery</li>
 *   <li>{@code question_version(subject_id)}</li>
 *   <li>{@code question_version(topic_id)}</li>
 *   <li>{@code question_version(chapter_id)}</li>
 *   <li>{@code question_version(status)}</li>
 *   <li>{@code question_version(question_type)}</li>
 *   <li>{@code question_version USING gin (title gin_trgm_ops)} — for LIKE search</li>
 *   <li>{@code question_version USING gin (question_text gin_trgm_ops)} — for LIKE search</li>
 * </ul>
 *
 * <p>Current version is defined as {@code max(version_number)}.
 * If the business rule changes to "last published version",
 * add {@code AND status = 'PUBLISHED'} to the subquery or stored {@code current_version_id} on the question table.
 */
public final class QuestionSpecifications {

    private QuestionSpecifications() {
    }

    private static Predicate currentVersionPredicate(
            Root<QuestionEntity> root,
            CriteriaQuery<?> query,
            CriteriaBuilder cb,
            Join<QuestionEntity, QuestionVersionEntity> versions) {
        Subquery<Integer> maxVersion = query.subquery(Integer.class);
        Root<QuestionVersionEntity> mv = maxVersion.from(QuestionVersionEntity.class);
        maxVersion.select(cb.max(mv.get("versionNumber")))
                .where(cb.equal(mv.get("question").get("id"), root.get("id")));
        return cb.equal(versions.get("versionNumber"), maxVersion);
    }

    public static Specification<QuestionEntity> withFilter(QuestionSearchFilter filter) {
        return (root, query, cb) -> {
            Join<QuestionEntity, QuestionVersionEntity> versions =
                    root.join("versions", JoinType.INNER);

            List<Predicate> predicates = new ArrayList<>();
            predicates.add(currentVersionPredicate(root, query, cb, versions));

            if (filter.activityId() != null) {
                Join<Object, Object> activity = root.join("activity", JoinType.INNER);
                predicates.add(cb.equal(activity.get("id"), filter.activityId()));
            }
            if (filter.lessonId() != null) {
                Join<Object, Object> activity = root.join("activity", JoinType.INNER);
                Join<Object, Object> lesson = activity.join("lesson", JoinType.INNER);
                predicates.add(cb.equal(lesson.get("id"), filter.lessonId()));
            }
            if (filter.subjectId() != null) {
                predicates.add(cb.equal(versions.get("subjectId"), filter.subjectId()));
            }
            if (filter.topicId() != null) {
                predicates.add(cb.equal(versions.get("topicId"), filter.topicId()));
            }
            if (filter.chapterId() != null) {
                predicates.add(cb.equal(versions.get("chapterId"), filter.chapterId()));
            }
            if (filter.type() != null) {
                predicates.add(cb.equal(versions.get("questionType"), filter.type()));
            }
            if (filter.status() != null) {
                predicates.add(cb.equal(versions.get("status"), filter.status()));
            }
            if (filter.difficultyMin() != null) {
                predicates.add(cb.ge(versions.get("difficultyLevel"), filter.difficultyMin()));
            }
            if (filter.difficultyMax() != null) {
                predicates.add(cb.le(versions.get("difficultyLevel"), filter.difficultyMax()));
            }
            if (filter.search() != null && !filter.search().isBlank()) {
                String sanitized = filter.search().trim().toLowerCase(Locale.ROOT);
                String pattern = "%" + sanitized + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(versions.get("title")), pattern),
                        cb.like(cb.lower(versions.get("questionText")), pattern)
                ));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
