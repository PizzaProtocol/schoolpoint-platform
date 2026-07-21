package ru.ildar.schoolpoint.user.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;
import ru.ildar.schoolpoint.progression.domain.XpGainResult;
import ru.ildar.schoolpoint.user.repository.StudentProfileRepository;

@Service
public class XpService {

    private final StudentProfileRepository studentProfileRepository;

    public XpService(StudentProfileRepository studentProfileRepository) {
        this.studentProfileRepository = studentProfileRepository;
    }

    @Transactional
    public XpGainResult addXp(StudentProfileEntity student, int amount) {
        int previousLevel = student.getLevel();
        int newXp = student.getTotalXp() + amount;
        student.setTotalXp(newXp);

        int newLevel = calculateLevel(newXp);
        if (newLevel > previousLevel) {
            student.setLevel(newLevel);
        }

        studentProfileRepository.save(student);
        return XpGainResult.of(previousLevel, student.getLevel(), amount, newXp);
    }

    private int calculateLevel(int xp) {
        if (xp >= 700) return 4;
        if (xp >= 300) return 3;
        if (xp >= 100) return 2;
        return 1;
    }
}