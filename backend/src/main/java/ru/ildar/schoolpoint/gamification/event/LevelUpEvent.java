package ru.ildar.schoolpoint.gamification.event;

import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.time.LocalDateTime;
import java.util.UUID;

public record LevelUpEvent(
        UUID eventId,
        Long studentProfileId,
        Integer previousLevel,
        Integer newLevel,
        LocalDateTime occurredAt
) {
    public LevelUpEvent {
        if (eventId == null) {
            eventId = UUID.randomUUID();
        }
        if (occurredAt == null) {
            occurredAt = LocalDateTime.now();
        }
    }

    public static LevelUpEvent create(StudentProfileEntity studentProfile, Integer previousLevel) {
        return new LevelUpEvent(
                UUID.randomUUID(),
                studentProfile.getId(),
                previousLevel,
                studentProfile.getLevel(),
                LocalDateTime.now()
        );
    }
}
