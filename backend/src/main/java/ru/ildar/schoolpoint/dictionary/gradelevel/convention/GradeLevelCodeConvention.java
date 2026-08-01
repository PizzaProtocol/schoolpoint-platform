package ru.ildar.schoolpoint.dictionary.gradelevel.convention;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.code.CodeResolver;

import java.util.regex.Pattern;

@Component
public class GradeLevelCodeConvention implements CodeResolver {

    private static final Pattern GRADE_PATTERN =
            Pattern.compile("^(\\d+)\\s*класс$", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    @Override
    public String resolve(String source) {
        if (source == null) {
            return null;
        }
        var matcher = GRADE_PATTERN.matcher(source.trim());
        if (matcher.matches()) {
            return "GRADE_" + matcher.group(1);
        }
        return null;
    }
}
