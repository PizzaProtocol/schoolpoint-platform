package ru.ildar.schoolpoint.common.code;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Generates immutable dictionary codes.
 *
 * <p>The generated code:
 * <ul>
 *   <li>is deterministic;</li>
 *   <li>never changes after creation;</li>
 *   <li>is unique within the dictionary scope;</li>
 *   <li>may be customized by a {@link CodeResolver}.</li>
 * </ul>
 */
@Slf4j
@Component
public class CodeGenerator {

    private final CodeNormalizer normalizer;
    private final UniqueCodePolicy uniqueCodePolicy;
    private final CodeResolver defaultCodeResolver;

    public CodeGenerator(CodeNormalizer normalizer,
                         UniqueCodePolicy uniqueCodePolicy,
                         CodeResolver defaultCodeResolver) {
        this.normalizer = normalizer;
        this.uniqueCodePolicy = uniqueCodePolicy;
        this.defaultCodeResolver = defaultCodeResolver;
    }

    public String generate(String name, CodeUniquenessChecker checker) {
        return generate(name, checker, defaultCodeResolver);
    }

    public String generate(String name, CodeUniquenessChecker checker, CodeResolver resolver) {
        String resolved = resolver.resolve(name);
        String baseCode = (resolved != null && !resolved.isBlank())
                ? resolved
                : normalizer.normalize(name);
        return makeUnique(baseCode, checker);
    }

    public String generateFromBase(String baseCode, CodeUniquenessChecker checker) {
        if (baseCode == null || baseCode.isBlank()) {
            throw new IllegalArgumentException("Base code must not be blank");
        }
        return makeUnique(baseCode, checker);
    }

    private String makeUnique(String baseCode, CodeUniquenessChecker checker) {
        String unique = uniqueCodePolicy.ensureUnique(baseCode, checker);
        log.debug("Generated code: {} from base: {}", unique, baseCode);
        return unique;
    }
}
