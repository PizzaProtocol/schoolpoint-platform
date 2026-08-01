package ru.ildar.schoolpoint.common.code;

public interface UniqueCodePolicy {

    String ensureUnique(String baseCode, CodeUniquenessChecker checker);
}
