package ru.ildar.schoolpoint.dictionary.gradevalue.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import ru.ildar.schoolpoint.dictionary.gradescale.entity.GradeScaleEntity;

@Entity
@Getter
@Setter
@Table(
        name = "grade_values",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_scale_value", columnNames = {"scale_id", "grade_value"}),
                @UniqueConstraint(name = "uk_scale_label", columnNames = {"scale_id", "label"})
        }
)
public class GradeValueEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // связь со шкалой
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "scale_id", nullable = false)
    private GradeScaleEntity scale;

    @Column(name = "grade_value", nullable = false)
    private Integer gradeValue;

    @Column(name = "label", nullable = false)
    private String label;

    @Column(name = "short_label")
    private String shortLabel;

    @Column(name = "sort_order", nullable = false)
    private Integer sortOrder;

     @Column(name = "is_active", nullable = false)
     private boolean active;

     // ===== getters / setters =====

}
