package ru.ildar.schoolpoint.education.application.code;

import org.springframework.stereotype.Component;

/**
 * Форматирует технический код активности: {@code ACT-000001}.
 */
@Component
public class ActivityCodeFormatter {

    public static final String PREFIX = "ACT";
    public static final int WIDTH = 6;

    public String format(long number) {
        return PREFIX + "-" + String.format("%0" + WIDTH + "d", number);
    }
}
