package ru.ildar.schoolpoint.audit.javers;

import org.javers.core.Javers;
import org.javers.core.JaversBuilder;
import org.javers.core.diff.ListCompareAlgorithm;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.math.BigDecimal;
import java.math.BigInteger;

/**
 * Конфигурация JaVers как промышленного Diff Engine для Enterprise Audit Trail.
 *
 * <p>Настраивает один экземпляр JaVers с:
 * <ul>
 *   <li>MappingStyle.FIELD — работа через поля, а не геттеры.
 *       Обеспечивает корректную работу с Hibernate proxies.</li>
 *   <li>Кастомный компаратор для BigDecimal — сравнение через compareTo,
 *       а не equals (чтобы 1.0 и 1.00 считались равными).</li>
 *   <li>Отключение Initial/Terminal Changes — нам не нужны виртуальные
 *       изменения с "пустым" объектом.</li>
 *   <li>Простой алгоритм сравнения списков (SIMPLE).</li>
 * </ul>
 *
 * <p>Единственный экземпляр JaVers используется для всех сравнений.
 */
@Configuration
public class JaVersConfig {

    @Bean
    public Javers javers() {
        return JaversBuilder.javers()
            .registerValue(BigDecimal.class, (a, b) -> a.compareTo(b) == 0)
            .registerValue(BigInteger.class, (a, b) -> a.compareTo(b) == 0)
            .withInitialChanges(false)
            .withTerminalChanges(false)
            .withListCompareAlgorithm(ListCompareAlgorithm.SIMPLE)
            .withMappingStyle(org.javers.core.MappingStyle.FIELD)
            .build();
    }
}
