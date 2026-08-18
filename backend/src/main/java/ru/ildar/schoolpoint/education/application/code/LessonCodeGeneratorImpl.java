package ru.ildar.schoolpoint.education.application.code;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.infrastructure.sequence.LessonSequenceRepository;

@Service
@RequiredArgsConstructor
public class LessonCodeGeneratorImpl implements LessonCodeGenerator {

    private final LessonSequenceRepository lessonSequenceRepository;
    private final LessonCodeFormatter lessonCodeFormatter;

    @Override
    public String generate() {
        return lessonCodeFormatter.format(lessonSequenceRepository.nextValue());
    }
}