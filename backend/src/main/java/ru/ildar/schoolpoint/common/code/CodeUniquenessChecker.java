package ru.ildar.schoolpoint.common.code;

@FunctionalInterface
public interface CodeUniquenessChecker {

    boolean exists(String code);
}
