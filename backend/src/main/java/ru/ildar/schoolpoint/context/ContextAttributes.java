package ru.ildar.schoolpoint.context;

public final class ContextAttributes {

    public static final String TENANT_HEADER =
        ContextAttributes.class.getName() + ".TENANT_HEADER";
    public static final String SCHOOL_ID_HEADER =
        ContextAttributes.class.getName() + ".SCHOOL_ID_HEADER";

    private ContextAttributes() {
    }
}
