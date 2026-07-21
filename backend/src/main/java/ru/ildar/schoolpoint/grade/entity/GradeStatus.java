package ru.ildar.schoolpoint.grade.entity;

public enum GradeStatus {
    PENDING,   // создана учеником, ждёт подтверждения
    APPROVED,  // подтверждена (учитель/родитель)
    REJECTED   // отклонена
}
