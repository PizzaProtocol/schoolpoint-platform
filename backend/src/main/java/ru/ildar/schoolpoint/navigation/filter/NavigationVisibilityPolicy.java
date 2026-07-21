package ru.ildar.schoolpoint.navigation.filter;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.navigation.dto.NavigationContext;
import ru.ildar.schoolpoint.navigation.entity.NavigationItemEntity;

import java.util.*;

/**
 * Определяет, какие элементы навигации разрешены пользователю.
 *
 * <p>Единственная ответственность: прогнать каждый элемент через
 * {@link NavigationFilterChain} и вернуть множество ID разрешённых элементов.
 *
 * <p>Не выполняет:
 * <ul>
 *   <li>Force-include родителей — делегировано {@link NavigationTreePruner}</li>
 *   <li>Удаление пустых контейнеров — делегировано {@link NavigationTreePruner}</li>
 *   <li>Построение дерева — делегировано {@code NavigationService}</li>
 * </ul>
 */
@Slf4j
@Component
public class NavigationVisibilityPolicy {

    private final NavigationFilterChain filterChain;

    public NavigationVisibilityPolicy(NavigationFilterChain filterChain) {
        this.filterChain = filterChain;
    }

    /**
     * Определяет множество ID элементов, разрешённых для данного пользователя.
     *
     * @param items все элементы навигации (из БД)
     * @param ctx   контекст навигации (permissions, screen mappings)
     * @return множество ID элементов, прошедших все фильтры
     */
    public Set<Long> filter(List<NavigationItemEntity> items, NavigationContext ctx) {
        Set<Long> allowed = new HashSet<>(items.size());

        for (NavigationItemEntity item : items) {
            boolean isAllowed = filterChain.isAllowed(item, ctx);
            if (isAllowed) {
                allowed.add(item.getId());
            }
        }

        if (log.isDebugEnabled()) {
            log.debug("NavigationVisibilityPolicy: {} items passed filter chain out of {}",
                    allowed.size(), items.size());
        }

        return Collections.unmodifiableSet(allowed);
    }
}
