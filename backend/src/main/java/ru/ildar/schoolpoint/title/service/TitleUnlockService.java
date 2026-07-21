package ru.ildar.schoolpoint.title.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.progression.domain.UnlockedTitle;
import ru.ildar.schoolpoint.title.entity.StudentTitleHistoryEntity;
import ru.ildar.schoolpoint.title.entity.TitleEntity;
import ru.ildar.schoolpoint.title.repository.StudentTitleHistoryRepository;
import ru.ildar.schoolpoint.title.repository.TitleRepository;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;
import ru.ildar.schoolpoint.user.repository.StudentProfileRepository;

import java.time.Instant;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class TitleUnlockService {

    private final TitleRepository titleRepository;
    private final StudentTitleHistoryRepository studentTitleHistoryRepository;
    private final StudentProfileRepository studentProfileRepository;

    public Optional<UnlockedTitle> unlock(StudentProfileEntity studentProfile, String titleCode, Instant timestamp) {
        Optional<TitleEntity> title = titleRepository.findByCode(titleCode);
        if (title.isEmpty()) {
            log.warn("Title with code '{}' not found, skipping unlock", titleCode);
            return Optional.empty();
        }

        if (studentTitleHistoryRepository.existsByStudentProfileIdAndTitle(
                studentProfile.getId(), title.get())) {
            return Optional.empty();
        }

        StudentTitleHistoryEntity history = new StudentTitleHistoryEntity();
        history.setStudentProfile(studentProfile);
        history.setTitle(title.get());
        history.setEarnedAt(timestamp);
        studentTitleHistoryRepository.save(history);

        if (studentProfile.getCurrentTitle() == null) {
            studentProfile.updateTitle(title.get());
            studentProfileRepository.save(studentProfile);
        }

        UnlockedTitle unlocked = UnlockedTitle.of(
                title.get().getCode(),
                title.get().getTitle(),
                title.get().getDescription(),
                timestamp
        );

        log.info("Unlocked title '{}' for student {}", titleCode, studentProfile.getId());
        return Optional.of(unlocked);
    }
}
