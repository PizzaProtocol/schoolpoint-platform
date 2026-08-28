package ru.ildar.schoolpoint.education.application.code;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.infrastructure.sequence.ActivitySequenceRepository;

@Service
@RequiredArgsConstructor
public class ActivityCodeGeneratorImpl implements ActivityCodeGenerator {

    private final ActivitySequenceRepository activitySequenceRepository;
    private final ActivityCodeFormatter activityCodeFormatter;

    @Override
    public String generate() {
        return activityCodeFormatter.format(activitySequenceRepository.nextValue());
    }
}
