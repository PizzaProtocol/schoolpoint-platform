package ru.ildar.schoolpoint.education.context;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.BDDMockito.given;

@ExtendWith(MockitoExtension.class)
class EducationSystemResolverTest {

    @Mock
    private EducationContext context;

    @Mock
    private EducationSystemLookupService lookupService;

    private EducationSystemResolver resolver;

    private final EducationContextData russiaData = new EducationContextData(1L, "RUSSIA", "Russia");
    private final EducationContextData ibData = new EducationContextData(2L, "IB", "International Baccalaureate");

    @BeforeEach
    void setUp() {
        resolver = new EducationSystemResolver(context, lookupService);
    }

    @Test
    void shouldResolveFromContextFirst() {
        given(context.hasCurrent()).willReturn(true);
        given(context.getCurrent()).willReturn(Optional.of(russiaData));

        var result = resolver.resolve(null, null);

        assertThat(result).isPresent();
        assertThat(result.get().code()).isEqualTo("RUSSIA");
    }

    @Test
    void shouldResolveFromQueryIdWhenNoContext() {
        given(context.hasCurrent()).willReturn(false);
        given(lookupService.findById(2L)).willReturn(Optional.of(ibData));

        var result = resolver.resolve(2L, null);

        assertThat(result).isPresent();
        assertThat(result.get().code()).isEqualTo("IB");
    }

    @Test
    void shouldResolveFromQueryCodeWhenNoContextAndNoId() {
        given(context.hasCurrent()).willReturn(false);
        given(lookupService.findActiveByCode("CAMBRIDGE")).willReturn(
                Optional.of(new EducationContextData(3L, "CAMBRIDGE", "Cambridge")));

        var result = resolver.resolve(null, "cambridge");

        assertThat(result).isPresent();
        assertThat(result.get().code()).isEqualTo("CAMBRIDGE");
    }

    @Test
    void shouldReturnEmptyWhenNothingSpecified() {
        given(context.hasCurrent()).willReturn(false);

        var result = resolver.resolve(null, null);

        assertThat(result).isEmpty();
    }

    @Test
    void contextShouldWinOverQueryParams() {
        given(context.hasCurrent()).willReturn(true);
        given(context.getCurrent()).willReturn(Optional.of(russiaData));

        // query param says IB, but context says RUSSIA
        var result = resolver.resolve(2L, "ib");

        assertThat(result).isPresent();
        assertThat(result.get().code()).isEqualTo("RUSSIA");
    }

    @Test
    void shouldReturnEmptyForBlankCode() {
        given(context.hasCurrent()).willReturn(false);

        var result = resolver.resolve(null, "   ");

        assertThat(result).isEmpty();
    }

    @Test
    void shouldReturnEmptyForEmptyCode() {
        given(context.hasCurrent()).willReturn(false);

        var result = resolver.resolve(null, "");

        assertThat(result).isEmpty();
    }

    // --- require() tests ---

    @Test
    void shouldReturnDataWhenResolved() {
        given(context.hasCurrent()).willReturn(true);
        given(context.getCurrent()).willReturn(Optional.of(russiaData));

        var result = resolver.require(null, null);

        assertThat(result.code()).isEqualTo("RUSSIA");
    }

    @Test
    void shouldThrowWhenUnresolved() {
        given(context.hasCurrent()).willReturn(false);

        assertThatThrownBy(() -> resolver.require(null, null))
                .isInstanceOf(EducationSystemRequiredException.class)
                .hasMessage("Education system is required");
    }

    // --- requireEntity() tests ---

    @Test
    void shouldResolveEntityFromContext() {
        given(context.hasCurrent()).willReturn(true);
        given(context.getCurrent()).willReturn(Optional.of(russiaData));
        var entity = new EducationSystemEntity("RUSSIA", "Russia", null, 0L);
        setEntityId(entity, 1L);
        given(lookupService.findEntityById(1L)).willReturn(Optional.of(entity));

        var result = resolver.requireEntity(null, null);

        assertThat(result.getId()).isEqualTo(1L);
        assertThat(result.getCode()).isEqualTo("RUSSIA");
    }

    @Test
    void shouldResolveEntityFromQueryId() {
        given(context.hasCurrent()).willReturn(false);
        var entity = new EducationSystemEntity("IB", "International Baccalaureate", null, 0L);
        setEntityId(entity, 2L);
        given(lookupService.findById(2L)).willReturn(Optional.of(ibData));
        given(lookupService.findEntityById(2L)).willReturn(Optional.of(entity));

        var result = resolver.requireEntity(2L, null);

        assertThat(result.getId()).isEqualTo(2L);
        assertThat(result.getCode()).isEqualTo("IB");
    }

    @Test
    void shouldThrowWhenResolvedEntityNotFoundInDb() {
        given(context.hasCurrent()).willReturn(true);
        given(context.getCurrent()).willReturn(Optional.of(russiaData));
        given(lookupService.findEntityById(1L)).willReturn(Optional.empty());

        assertThatThrownBy(() -> resolver.requireEntity(null, null))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("RUSSIA")
                .hasMessageContaining("id=1");
    }

    @Test
    void requireEntityShouldThrowWhenNoSystemResolved() {
        given(context.hasCurrent()).willReturn(false);

        assertThatThrownBy(() -> resolver.requireEntity(null, null))
                .isInstanceOf(EducationSystemRequiredException.class)
                .hasMessage("Education system is required");
    }

    /**
     * Helper to set ID on entity using reflection since the entity
     * doesn't expose a public setter for id.
     */
    private static void setEntityId(EducationSystemEntity entity, Long id) {
        try {
            var field = ru.ildar.schoolpoint.common.entity.ContentBaseEntity.class.getDeclaredField("id");
            field.setAccessible(true);
            field.set(entity, id);
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }
}
