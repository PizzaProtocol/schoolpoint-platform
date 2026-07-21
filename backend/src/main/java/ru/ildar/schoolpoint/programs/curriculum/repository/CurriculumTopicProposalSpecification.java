package ru.ildar.schoolpoint.programs.curriculum.repository;

import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicProposalFilter;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumTopicProposalEntity;

import java.util.ArrayList;
import java.util.List;

public final class CurriculumTopicProposalSpecification {

    private CurriculumTopicProposalSpecification() {
    }

    public static Specification<CurriculumTopicProposalEntity> fromFilter(
            CurriculumTopicProposalFilter filter) {
        return (root, query, cb) -> {
            if (filter == null) {
                return cb.conjunction();
            }

            List<Predicate> predicates = new ArrayList<>();

            if (filter.status() != null) {
                predicates.add(cb.equal(root.get("status"), filter.status()));
            }

            if (filter.createdBy() != null) {
                predicates.add(cb.equal(root.get("createdBy"), filter.createdBy()));
            }

            if (filter.createdAfter() != null) {
                predicates.add(cb.greaterThanOrEqualTo(
                        root.get("createdAt"), filter.createdAfter()));
            }

            if (filter.createdBefore() != null) {
                predicates.add(cb.lessThanOrEqualTo(
                        root.get("createdAt"), filter.createdBefore()));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };
    }
}
