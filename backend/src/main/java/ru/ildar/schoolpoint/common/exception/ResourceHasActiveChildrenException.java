package ru.ildar.schoolpoint.common.exception;

public class ResourceHasActiveChildrenException extends ConflictException {

    public static final String CODE = "RESOURCE_HAS_ACTIVE_CHILDREN";

    private final String resource;
    private final String childResource;

    public ResourceHasActiveChildrenException(String resource, String childResource, String message) {
        super(message, CODE);
        this.resource = resource;
        this.childResource = childResource;
    }

    public String getResource() {
        return resource;
    }

    public String getChildResource() {
        return childResource;
    }
}
