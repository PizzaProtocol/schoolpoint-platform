package ru.ildar.schoolpoint.audit.service;

import org.springframework.stereotype.Service;

import java.util.Map;

@Service
public class ErrorReasonResolver {

    private static final String DEFAULT_REASON = "Внутренняя ошибка сервера";

    private static final Map<String, String> ERROR_REASONS = Map.ofEntries(
        Map.entry("ru.ildar.schoolpoint.common.exception.BusinessException", "Бизнес-ошибка"),
        Map.entry("ru.ildar.schoolpoint.common.exception.DuplicateException", "Объект с таким кодом уже существует"),
        Map.entry("ru.ildar.schoolpoint.common.exception.NotFoundException", "Объект не найден"),
        Map.entry("ru.ildar.schoolpoint.common.exception.ConflictException", "Конфликт данных"),
        Map.entry("ru.ildar.schoolpoint.common.exception.ForbiddenException", "Недостаточно прав"),
        Map.entry("ru.ildar.schoolpoint.common.exception.UnauthorizedException", "Требуется аутентификация"),
        Map.entry("ru.ildar.schoolpoint.authorization.exception.AccessDeniedException", "Доступ запрещён"),
        Map.entry("org.springframework.security.access.AccessDeniedException", "Недостаточно прав"),
        Map.entry("org.springframework.security.authentication.AuthenticationCredentialsNotFoundException", "Требуется аутентификация"),
        Map.entry("org.springframework.security.authentication.BadCredentialsException", "Неверные учётные данные"),
        Map.entry("org.springframework.security.authentication.LockedException", "Учётная запись заблокирована"),
        Map.entry("org.springframework.security.authentication.DisabledException", "Учётная запись отключена"),
        Map.entry("org.springframework.security.authentication.AccountExpiredException", "Срок действия учётной записи истёк"),
        Map.entry("io.jsonwebtoken.ExpiredJwtException", "Истёк срок действия токена"),
        Map.entry("io.jsonwebtoken.JwtException", "Недействительный токен"),
        Map.entry("org.springframework.web.bind.MethodArgumentNotValidException", "Ошибка валидации"),
        Map.entry("jakarta.validation.ConstraintViolationException", "Нарушение ограничения"),
        Map.entry("org.springframework.dao.DataIntegrityViolationException", "Нарушение целостности данных"),
        Map.entry("org.springframework.dao.DataAccessException", "Ошибка доступа к данным"),
        Map.entry("org.springframework.web.HttpRequestMethodNotSupportedException", "Метод не поддерживается"),
        Map.entry("org.springframework.web.servlet.resource.NoResourceFoundException", "Ресурс не найден"),
        Map.entry("jakarta.persistence.EntityNotFoundException", "Сущность не найдена"),
        Map.entry("org.springframework.orm.ObjectOptimisticLockingFailureException", "Конфликт оптимистичной блокировки"),
        Map.entry("org.springframework.dao.OptimisticLockingFailureException", "Конфликт блокировки")
    );

    public String resolve(Throwable exception) {
        String reason = ERROR_REASONS.get(exception.getClass().getName());
        if (reason != null) return reason;

        for (Class<?> cls = exception.getClass(); cls != null && cls != Throwable.class; cls = cls.getSuperclass()) {
            String mapped = ERROR_REASONS.get(cls.getName());
            if (mapped != null) return mapped;
        }

        String msg = exception.getMessage();
        if (msg != null && !msg.isBlank()
            && !msg.contains("Full authentication")
            && !msg.contains("Access is denied")
            && !msg.contains("An Authentication object was not found")) {
            return msg;
        }
        return DEFAULT_REASON;
    }
}
