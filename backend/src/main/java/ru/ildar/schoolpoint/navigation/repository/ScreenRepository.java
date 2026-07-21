package ru.ildar.schoolpoint.navigation.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.navigation.entity.ScreenEntity;

import java.util.Optional;

public interface ScreenRepository extends JpaRepository<ScreenEntity, Long> {

    Optional<ScreenEntity> findByCode(String code);
}
