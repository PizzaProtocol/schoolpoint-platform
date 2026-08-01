package ru.ildar.schoolpoint.common.code;

import org.springframework.stereotype.Component;

@Component
public class DefaultUniqueCodePolicy implements UniqueCodePolicy {

    @Override
    public String ensureUnique(String baseCode, CodeUniquenessChecker checker) {
        if (!checker.exists(baseCode)) {
            return baseCode;
        }
        int suffix = 2;
        String candidate;
        do {
            candidate = baseCode + "_" + suffix;
            suffix++;
        } while (checker.exists(candidate));
        return candidate;
    }
}
