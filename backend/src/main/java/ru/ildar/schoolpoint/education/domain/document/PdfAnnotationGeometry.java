package ru.ildar.schoolpoint.education.domain.document;

/**
 * Domain-level geometry/type view consumed by {@link PdfFieldGeometryValidator}.
 *
 * <p>Transport DTOs may implement this view without making the domain depend on
 * application-layer DTO classes.</p>
 */
public interface PdfAnnotationGeometry {

    int pageIndex();

    int sortOrder();

    String type();

    String color();

    double opacity();

    Double width();

    String points();

    String rects();

    String textContent();

    Double fontSize();
}
