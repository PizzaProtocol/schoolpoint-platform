package ru.ildar.schoolpoint.onboarding.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.common.entity.BaseEntity;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

@Entity(name = "OnboardingQuizAttemptEntity")
@Getter
@Setter
@NoArgsConstructor
@Table(name = "quiz_attempts")
public class QuizAttemptEntity extends BaseEntity {

    @ManyToOne
    private StudentProfileEntity student;
    
    @ManyToOne
    private QuizQuestionEntity question;
    
    private String selectedAnswer;
    
    private boolean correct;
}