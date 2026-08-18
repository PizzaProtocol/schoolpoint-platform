package ru.ildar.schoolpoint.education.application.code;

import org.springframework.stereotype.Component;

/**
 * Форматирует технический код урока: {@code LES-000001}.
 */
@Component
public class LessonCodeFormatter {

    public static final String PREFIX = "LES";
    public static final int WIDTH = 6;

    public String format(long number) {
        return PREFIX + "-" + String.format("%0" + WIDTH + "d", number);
    }
}