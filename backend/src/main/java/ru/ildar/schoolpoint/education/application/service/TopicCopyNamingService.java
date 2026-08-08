package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Построение имени копии {@link Topic}.
 * <p>
 * Единственное место, которое знает, как именно формируется имя копии
 * ({@code "Тема (копия)"}, {@code "Тема (копия 2)"} и т.д.).
 */
@Service
@RequiredArgsConstructor
public class TopicCopyNamingService {

    private static final Pattern COPY_SUFFIX_PATTERN =
            Pattern.compile("^(.+?)\\s*\\(копия(?:\\s+\\d+)?\\)$");

    private final EducationTopicRepository topicRepository;

    /**
     * Подбирает уникальное название копии в рамках предмета:
     * {@code "Тема (копия)"}, {@code "Тема (копия 2)"}, {@code "Тема (копия 3)"} и т.д.
     * <p>
     * Исходное название нормализуется: суффикс {@code " (копия)"} / {@code " (копия N)"}
     * срезается, поэтому дублирование копии не порождает {@code "Тема (копия) (копия)"}.
     */
    public String resolveDuplicateTitle(Long subjectId, String sourceTitle) {
        String baseTitle = stripCopySuffix(sourceTitle);
        String candidate = baseTitle + " (копия)";
        int n = 2;
        while (topicRepository.existsByProgramGradeSubjectIdAndTitleAndIsDeletedFalse(subjectId, candidate)) {
            candidate = baseTitle + " (копия " + n + ")";
            n++;
        }
        return candidate;
    }

    /**
     * Срезает суффикс копии с названия, рекурсивно (для {@code "Тема (копия) (копия)"}).
     */
    public String stripCopySuffix(String title) {
        if (title == null || title.isBlank()) {
            return title;
        }
        String current = title;
        Matcher matcher;
        while ((matcher = COPY_SUFFIX_PATTERN.matcher(current)).matches()) {
            current = matcher.group(1);
        }
        return current;
    }
}