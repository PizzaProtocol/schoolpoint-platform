package ru.ildar.schoolpoint.education.application.code;

import org.springframework.stereotype.Component;

/**
 * Форматирует технический код темы: {@code TOP-000001}.
 */
@Component
public class TopicCodeFormatter {

    public static final String PREFIX = "TOP";
    public static final int WIDTH = 6;

    public String format(long number) {
        return PREFIX + "-" + String.format("%0" + WIDTH + "d", number);
    }
}
