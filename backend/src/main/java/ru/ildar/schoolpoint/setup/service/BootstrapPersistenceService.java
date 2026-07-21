package ru.ildar.schoolpoint.setup.service;

import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.database.DatabaseConstraints;
import ru.ildar.schoolpoint.audit.annotation.AuditExempt;
import ru.ildar.schoolpoint.setup.exception.SetupAlreadyCompletedException;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

@Service
@AuditExempt(reason = "Bootstrap — startup-only, single-use")
public class BootstrapPersistenceService {

    private final UserRepository userRepository;

    public BootstrapPersistenceService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Transactional
    public UserEntity saveInitialAdmin(UserEntity admin) {
        try {
            return userRepository.saveAndFlush(admin);
        } catch (DataIntegrityViolationException e) {
            throw translate(e);
        }
    }

    private RuntimeException translate(DataIntegrityViolationException e) {
        Throwable cause = e;
        while (cause != null) {
            if (cause instanceof ConstraintViolationException cv) {
                if (DatabaseConstraints.UQ_SINGLE_SYSTEM_ADMIN.equals(cv.getConstraintName())) {
                    return new SetupAlreadyCompletedException("Initial admin already exists");
                }
            }
            cause = cause.getCause();
        }
        return e;
    }
}