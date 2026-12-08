package ru.ildar.schoolpoint.math.fraction.recommendation;

/**
 * Уровень важности рекомендации для UI.
 * 
 * <p>INFO — обычный совет (сократи, выдели целую часть).
 * WARNING — повышенное внимание (например, если дробь и сократима, и неправильная).
 */
public enum Severity {
    INFO,
    WARNING
}
