package ru.ildar.schoolpoint.education.domain.document;

/**
 * Domain-level geometry/type view consumed by {@link PdfFieldGeometryValidator}.
 *
 * <p>Transport DTOs may implement this view without making the domain depend on
 * application-layer DTO classes.</p>
 */
public interface PdfFieldGeometry {

    int pageIndex();

    int sortOrder();

    double x();

    double y();

    double width();

    double height();

    String fieldType();

    String name();

    Integer fontSize();

    String correctAnswers();
}
