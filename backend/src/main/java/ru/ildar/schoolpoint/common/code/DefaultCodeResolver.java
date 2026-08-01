package ru.ildar.schoolpoint.common.code;

import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

@Component
@Primary
public class DefaultCodeResolver implements CodeResolver {

    @Override
    public String resolve(String source) {
        return null;
    }
}
