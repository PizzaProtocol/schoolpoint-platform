package ru.ildar.schoolpoint.education.controller;

import org.springframework.core.MethodParameter;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import ru.ildar.schoolpoint.auth.model.CurrentUser;

/**
 * Общий тестовый резолвер аргумента {@link CurrentUser} для MockMvc-тестов контроллеров.
 * Избавляет от дублирования анонимного {@link HandlerMethodArgumentResolver} в каждом классе тестов.
 */
final class TestCurrentUserArgumentResolver implements HandlerMethodArgumentResolver {

    private final CurrentUser currentUser;

    TestCurrentUserArgumentResolver(Long userId) {
        this(new CurrentUser(userId, "teacher", false));
    }

    TestCurrentUserArgumentResolver(CurrentUser currentUser) {
        this.currentUser = currentUser;
    }

    @Override
    public boolean supportsParameter(MethodParameter parameter) {
        return parameter.getParameterType().equals(CurrentUser.class);
    }

    @Override
    public Object resolveArgument(MethodParameter parameter,
                                  ModelAndViewContainer mavContainer,
                                  NativeWebRequest webRequest,
                                  WebDataBinderFactory binderFactory) {
        return currentUser;
    }
}
