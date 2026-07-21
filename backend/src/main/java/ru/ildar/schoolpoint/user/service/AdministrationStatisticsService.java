package ru.ildar.schoolpoint.user.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.security.model.AdministrativeRoles;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.repository.UserRepository;

@Service
public class AdministrationStatisticsService {

    private final UserRepository userRepository;

    public AdministrationStatisticsService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public boolean administratorExists() {
        return countAdministrators() > 0;
    }

    @Transactional(readOnly = true)
    public long countAdministrators() {
        return userRepository.countUsersByRoleCodes(AdministrativeRoles.ALL, UserStatus.DELETED);
    }
}