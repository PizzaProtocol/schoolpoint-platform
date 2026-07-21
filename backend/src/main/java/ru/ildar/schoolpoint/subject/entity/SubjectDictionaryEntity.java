package ru.ildar.schoolpoint.subject.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "subject_dictionary")
public class SubjectDictionaryEntity {

    @Id
    private Long id;

    private String name;

    @ManyToOne
    private SubjectTypeEntity type;

    @Column(name = "sort_order")
    private Integer sortOrder = 0;
    private boolean active = true;

    public SubjectDictionaryEntity() {}

    public SubjectDictionaryEntity(String name, SubjectTypeEntity type) {
        this.name = name;
        this.type = type;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public SubjectTypeEntity getType() { return type; }
    public void setType(SubjectTypeEntity type) { this.type = type; }

    public Integer getSortOrder() { return sortOrder; }
    public void setSortOrder(Integer sortOrder) { this.sortOrder = sortOrder; }

    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
}
