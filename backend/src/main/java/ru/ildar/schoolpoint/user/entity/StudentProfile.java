package ru.ildar.schoolpoint.user.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "student_profile")
public class StudentProfile {
    
    @Id
    private Long id;

    @OneToOne
    private UserEntity user;

    @ManyToOne
    private ParentProfile parent;

    public Long getId() {
        return id;
    }

    public UserEntity getUser() {
        return user;
    }

    public ParentProfile getParent() {
        return parent;
    }
}
