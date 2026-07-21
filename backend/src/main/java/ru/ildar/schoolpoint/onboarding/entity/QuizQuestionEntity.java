package ru.ildar.schoolpoint.onboarding.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import ru.ildar.schoolpoint.common.entity.BaseEntity;

@Entity(name = "OnboardingQuizQuestionEntity")
@Getter
@Setter
@NoArgsConstructor
@Table(name = "quiz_questions")
public class QuizQuestionEntity extends BaseEntity {

    private Integer gradeLevel;
    
    private String subject;
    
    @Column(length = 1000)
    private String question;
    
    @Column(length = 2000)
    private String optionsJson;
    
    private String correctAnswer;
    
    private Integer xpReward;
}