package ru.ildar.schoolpoint.user.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OneToOne;

import java.util.List;

@Entity
public class ParentProfile {
    @Id
    private Long id;

    @OneToOne
    private UserEntity user;

    @OneToMany(mappedBy = "parent")
    private List<StudentProfile> children;

    public UserEntity getUser() {
        return user;
    }
}
