package ru.ildar.schoolpoint.grade.rule.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.user.entity.UserEntity;


@Entity
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "grade_rules")
public class GradeRuleEntity extends BaseEntity {

    @Column(nullable = false)
    private Integer gradeValue;
    @Column(nullable = false)
    private Integer points;
      @Column(name = "is_active", nullable = false)
      private boolean active;

      @ManyToOne(optional = false)
      @JoinColumn(name = "created_by")
      private UserEntity createdBy;

      public boolean isActive() {
          return active;
      }
}