package ru.ildar.schoolpoint.profile.entity;

import java.io.Serializable;
import java.util.Objects;

/**
 * Composite primary key for ParentStudentEntity.
 * Consists of parentProfile and studentProfile IDs.
 */
public class ParentStudentId implements Serializable {

    private Long parentProfile;
    private Long studentProfile;

    public ParentStudentId() {
    }

    public ParentStudentId(Long parentProfile, Long studentProfile) {
        this.parentProfile = parentProfile;
        this.studentProfile = studentProfile;
    }

    public Long getParentProfile() {
        return parentProfile;
    }

    public void setParentProfile(Long parentProfile) {
        this.parentProfile = parentProfile;
    }

    public Long getStudentProfile() {
        return studentProfile;
    }

    public void setStudentProfile(Long studentProfile) {
        this.studentProfile = studentProfile;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof ParentStudentId)) return false;
        ParentStudentId that = (ParentStudentId) o;
        return Objects.equals(parentProfile, that.parentProfile)
                && Objects.equals(studentProfile, that.studentProfile);
    }

    @Override
    public int hashCode() {
        return Objects.hash(parentProfile, studentProfile);
    }
}
