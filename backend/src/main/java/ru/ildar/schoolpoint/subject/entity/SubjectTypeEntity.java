package ru.ildar.schoolpoint.subject.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "subject_type")
public class SubjectTypeEntity {

    @Id
    private Long id;

    private String code;
    private String name;
    @Column(name = "sort_order")
    private Integer sortOrder = 0;
    private boolean active = true;

    public SubjectTypeEntity() {}

    public SubjectTypeEntity(String code, String name) {
        this.id = Long.valueOf(code.hashCode());
        this.code = code;
        this.name = name;
    }

    public Long getId() { return id; }

    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public Integer getSortOrder() { return sortOrder; }
    public void setSortOrder(Integer sortOrder) { this.sortOrder = sortOrder; }

    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
}
