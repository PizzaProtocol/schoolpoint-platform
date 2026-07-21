package ru.ildar.schoolpoint.dictionary.gradescale.entity;


import jakarta.persistence.*;
import lombok.*;


@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(
    name = "grade_scales",
    indexes = {
        @Index(name = "idx_grade_scale_active", columnList = "is_active")
    },
    uniqueConstraints = {
        @UniqueConstraint(columnNames = "code")
    }
)
public class GradeScaleEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Setter(AccessLevel.NONE)
    @Column(nullable = false, length = 30, updatable = false)
    private String code; // FIVE_POINT, HUNDRED_POINT

    @Column(nullable = false, length = 100)
    private String name;

    @Column(name = "min_value", nullable = false)
    private Integer minValue;

    @Column(name = "max_value", nullable = false)
    private Integer maxValue;

     @Column(name = "is_active", nullable = false)
     private boolean active;

    public GradeScaleEntity(String code, String name, Integer minValue, Integer maxValue) {
        setCode(code);
        setName(name);
        setMinValue(minValue);
        setMaxValue(maxValue);
    }

    public void setCode(String code) {
        if (code == null || code.isBlank()) {
            throw new IllegalArgumentException("Code cannot be blank");
        }
        String normalized = code.trim().toUpperCase();
        if (!normalized.matches("^[A-Z_]{2,30}$")) {
            throw new IllegalArgumentException("Invalid code format. Use A-Z and underscore only, length 2-30");
        }
        this.code = normalized;
    }

    public void setName(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("Name cannot be blank");
        }
        this.name = name.trim();
    }

    /**
     * minValue must be strictly less than maxValue
     * Note: Cross-field validation is handled in the service layer.
     * Entity setters should not depend on other field states to avoid
     * issues during JPA entity loading.
     */
    public void setMinValue(Integer minValue) {
        if (minValue == null) {
            throw new IllegalArgumentException("minValue cannot be null");
        }
        this.minValue = minValue;
    }

    /**
     * maxValue must be strictly greater than minValue
     * Note: Cross-field validation is handled in the service layer.
     * Entity setters should not depend on other field states to avoid
     * issues during JPA entity loading.
     */
    public void setMaxValue(Integer maxValue) {
        if (maxValue == null) {
            throw new IllegalArgumentException("maxValue cannot be null");
        }
        this.maxValue = maxValue;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        GradeScaleEntity that = (GradeScaleEntity) o;
        return id != null && id.equals(that.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
