package ru.ildar.schoolpoint.audit.service;

import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import jakarta.persistence.EntityNotFoundException;
import jakarta.validation.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.authentication.AccountExpiredException;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.security.authentication.LockedException;
import org.springframework.stereotype.Component;
import org.springframework.validation.BindException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import ru.ildar.schoolpoint.audit.model.ErrorCode;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.common.exception.ForbiddenException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.context.EducationSystemRequiredException;
import ru.ildar.schoolpoint.common.exception.OptimisticLockingConflictException;
import ru.ildar.schoolpoint.common.exception.RateLimitExceededException;
import ru.ildar.schoolpoint.common.exception.UnauthorizedException;

import java.util.Map;

@Component
public class ErrorCodeResolver {

    private static final Map<Class<? extends Throwable>, ErrorCode> EXCEPTION_CODES = Map.ofEntries(
        // ───────────── Authentication ─────────────
        Map.entry(InsufficientAuthenticationException.class, ErrorCode.AUTHENTICATION_REQUIRED),
        Map.entry(AuthenticationCredentialsNotFoundException.class, ErrorCode.AUTHENTICATION_REQUIRED),
        Map.entry(BadCredentialsException.class, ErrorCode.BAD_CREDENTIALS),
        Map.entry(LockedException.class, ErrorCode.ACCOUNT_LOCKED),
        Map.entry(DisabledException.class, ErrorCode.ACCOUNT_DISABLED),
        Map.entry(AccountExpiredException.class, ErrorCode.AUTHENTICATION_REQUIRED),
        Map.entry(UnauthorizedException.class, ErrorCode.AUTHENTICATION_REQUIRED),
        Map.entry(ExpiredJwtException.class, ErrorCode.TOKEN_EXPIRED),
        Map.entry(JwtException.class, ErrorCode.INVALID_TOKEN),

        // ───────────── Authorization ─────────────
        Map.entry(org.springframework.security.access.AccessDeniedException.class, ErrorCode.ACCESS_DENIED),
        Map.entry(ForbiddenException.class, ErrorCode.ACCESS_DENIED),
        Map.entry(ru.ildar.schoolpoint.authorization.exception.AccessDeniedException.class, ErrorCode.ACCESS_DENIED),

        // ───────────── Validation ─────────────
        Map.entry(MethodArgumentNotValidException.class, ErrorCode.VALIDATION_ERROR),
        Map.entry(ConstraintViolationException.class, ErrorCode.VALIDATION_ERROR),
        Map.entry(BindException.class, ErrorCode.VALIDATION_ERROR),
        Map.entry(HandlerMethodValidationException.class, ErrorCode.VALIDATION_ERROR),
        Map.entry(HttpMessageNotReadableException.class, ErrorCode.VALIDATION_ERROR),
        Map.entry(MissingServletRequestParameterException.class, ErrorCode.VALIDATION_ERROR),
        Map.entry(MethodArgumentTypeMismatchException.class, ErrorCode.INVALID_ARGUMENT),
        Map.entry(IllegalArgumentException.class, ErrorCode.INVALID_ARGUMENT),

        // ───────────── Database ─────────────
        Map.entry(DuplicateException.class, ErrorCode.DUPLICATE_ENTITY),
        Map.entry(DuplicateKeyException.class, ErrorCode.DUPLICATE_ENTITY),
        Map.entry(DataIntegrityViolationException.class, ErrorCode.DATA_INTEGRITY),
        Map.entry(ObjectOptimisticLockingFailureException.class, ErrorCode.OPTIMISTIC_LOCK),
        Map.entry(OptimisticLockingConflictException.class, ErrorCode.OPTIMISTIC_LOCK),
        Map.entry(EntityNotFoundException.class, ErrorCode.NOT_FOUND),

        // ───────────── Business ─────────────
        Map.entry(NotFoundException.class, ErrorCode.NOT_FOUND),
        Map.entry(NoResourceFoundException.class, ErrorCode.NOT_FOUND),
        Map.entry(ConflictException.class, ErrorCode.CONFLICT),
        Map.entry(BusinessException.class, ErrorCode.BUSINESS_ERROR),
        Map.entry(EducationSystemRequiredException.class, ErrorCode.BUSINESS_ERROR),
        Map.entry(HttpRequestMethodNotSupportedException.class, ErrorCode.METHOD_NOT_ALLOWED),

        // ───────────── Infrastructure ─────────────
        Map.entry(RateLimitExceededException.class, ErrorCode.RATE_LIMIT)
    );

    public ErrorCode resolve(Throwable exception) {
        if (exception == null) return ErrorCode.INTERNAL_ERROR;

        ErrorCode code = EXCEPTION_CODES.get(exception.getClass());
        if (code != null) return code;

        for (Class<?> cls = exception.getClass(); cls != null && cls != Throwable.class; cls = cls.getSuperclass()) {
            ErrorCode mapped = EXCEPTION_CODES.get(cls);
            if (mapped != null) return mapped;
        }

        return ErrorCode.UNKNOWN_ERROR;
    }
}
