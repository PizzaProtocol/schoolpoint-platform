package ru.ildar.schoolpoint.education.domain.document;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.education.application.dto.pdf.PdfPageGeometryDto;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("PdfPageGeometryValidator — E1.2 page geometry validation")
class PdfPageGeometryValidatorTest {

    private static PdfPageGeometryDto valid(int pageIndex) {
        return new PdfPageGeometryDto(pageIndex, 595, 842, 0, 0, 0, 595, 842);
    }

    @Test
    void validGeometryPasses() {
        assertThatCode(() -> PdfPageGeometryValidator.validate(List.of(valid(0), valid(1)), 3, false))
                .doesNotThrowAnyException();
    }

    @Test
    void nullGeometryIsLegacyAllowed() {
        assertThatCode(() -> PdfPageGeometryValidator.validate(null, 3, false))
                .doesNotThrowAnyException();
        assertThat(PdfPageGeometryValidator.parseAndValidate(null, 3, false)).isNull();
        assertThat(PdfPageGeometryValidator.parseAndValidate("  ", 3, false)).isNull();
    }

    @Test
    void emptyGeometryRejected() {
        assertThatThrownBy(() -> PdfPageGeometryValidator.validate(List.of(), 3, false))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("empty");
    }

    @Test
    void malformedJsonRejected() {
        assertThatThrownBy(() -> PdfPageGeometryValidator.parseAndValidate("not-json", 3, false))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("pageGeometry");
    }

    @Test
    void nonFiniteAndOutOfRangeDimensionsRejected() {
        List<PdfPageGeometryDto> invalid = List.of(
                new PdfPageGeometryDto(0, Double.NaN, 842, 0, 0, 0, 595, 842),
                new PdfPageGeometryDto(0, Double.POSITIVE_INFINITY, 842, 0, 0, 0, 595, 842),
                new PdfPageGeometryDto(0, 0, 842, 0, 0, 0, 595, 842),
                new PdfPageGeometryDto(0, 595, 842, 0, 0, 0, 0, 842),
                new PdfPageGeometryDto(0, 595, 842, 0, 0, 0, 595, -1),
                new PdfPageGeometryDto(0, 20_001, 842, 0, 0, 0, 595, 842)
        );
        for (PdfPageGeometryDto g : invalid) {
            assertThatThrownBy(() -> PdfPageGeometryValidator.validate(List.of(g), 3, false))
                    .isInstanceOf(BusinessException.class);
        }
    }

    @Test
    void cropBoxOriginAndRotationValidated() {
        assertThatThrownBy(() -> PdfPageGeometryValidator.validate(
                List.of(new PdfPageGeometryDto(0, 595, 842, 0, 100_001, 0, 595, 842)), 3, false))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("cropBoxX");
        assertThatThrownBy(() -> PdfPageGeometryValidator.validate(
                List.of(new PdfPageGeometryDto(0, 595, 842, 0, 0, Double.NaN, 595, 842)), 3, false))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("cropBoxY");
        assertThatThrownBy(() -> PdfPageGeometryValidator.validate(
                List.of(new PdfPageGeometryDto(0, 595, 842, 45, 0, 0, 595, 842)), 3, false))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("rotation");
        assertThatCode(() -> PdfPageGeometryValidator.validate(
                List.of(new PdfPageGeometryDto(0, 595, 842, 90, 0, 0, 595, 842),
                        new PdfPageGeometryDto(1, 595, 842, 180, 0, 0, 595, 842),
                        new PdfPageGeometryDto(2, 595, 842, 270, 0, 0, 595, 842)), 3, false))
                .doesNotThrowAnyException();
    }

    @Test
    void duplicateAndOutOfRangePageIndexRejected() {
        assertThatThrownBy(() -> PdfPageGeometryValidator.validate(
                List.of(valid(0), valid(0)), 3, false))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("duplicate");
        assertThatThrownBy(() -> PdfPageGeometryValidator.validate(List.of(valid(3)), 3, false))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("pageIndex");
        assertThatThrownBy(() -> PdfPageGeometryValidator.validate(List.of(valid(-1)), 3, false))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("pageIndex");
    }

    @Test
    void imageWithGeometryRejected() {
        assertThatThrownBy(() -> PdfPageGeometryValidator.validate(List.of(valid(0)), 1, true))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("IMAGE");
        assertThatCode(() -> PdfPageGeometryValidator.validate(null, 1, true))
                .doesNotThrowAnyException();
    }

    @Test
    void jsonRoundtrip() {
        List<PdfPageGeometryDto> geometry = List.of(
                new PdfPageGeometryDto(0, 500, 700, 90, 50, 60, 500, 700));
        String json = PdfPageGeometryValidator.toJson(geometry);
        assertThat(PdfPageGeometryValidator.parseAndValidate(json, 2, false)).isEqualTo(geometry);
        assertThat(PdfPageGeometryValidator.fromJsonOrNull(json)).isEqualTo(geometry);
    }
}
