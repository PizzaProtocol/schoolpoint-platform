package ru.ildar.schoolpoint.user.service.deletion;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserStatusHistoryRepository;

@Component
@Order(400)
public class StatusHistoryDeletionHandler implements UserDeletionHandler {

    private final UserStatusHistoryRepository repository;

    public StatusHistoryDeletionHandler(UserStatusHistoryRepository repository) {
        this.repository = repository;
    }

    @Override
    public String name() {
        return "StatusHistory";
    }

    @Override
    public int execute(UserEntity user, boolean dryRun) {
        var records = repository.findAllByUserOrderByChangedAtDesc(user);
        if (records.isEmpty()) {
            return 0;
        }
        if (!dryRun) {
            repository.deleteAll(records);
        }
        return records.size();
    }
}
