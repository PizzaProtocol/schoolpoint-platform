package ru.ildar.schoolpoint.approval.strategy;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.approval.model.ApprovalKey;
import ru.ildar.schoolpoint.common.exception.BusinessException;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
public class ApprovalStrategyRegistry {

    private final Map<ApprovalKey, ApprovalRequestHandler> handlers;

    public ApprovalStrategyRegistry(List<ApprovalRequestHandler> handlerList) {
        this.handlers = handlerList.stream()
                .collect(Collectors.toUnmodifiableMap(
                        ApprovalRequestHandler::key,
                        Function.identity(),
                        (existing, replacement) -> {
                            throw new IllegalStateException(
                                    "Duplicate handler for " + replacement.key() + ": " +
                                    existing.getClass().getSimpleName() + " and " +
                                    replacement.getClass().getSimpleName()
                            );
                        }
                ));
    }

    public ApprovalRequestHandler resolve(ApprovalKey key) {
        ApprovalRequestHandler handler = handlers.get(key);
        if (handler == null) {
            throw new BusinessException("No handler found for " + key);
        }
        return handler;
    }
}
