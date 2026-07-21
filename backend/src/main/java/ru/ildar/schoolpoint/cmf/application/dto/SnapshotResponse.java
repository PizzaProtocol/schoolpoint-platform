package ru.ildar.schoolpoint.cmf.application.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class SnapshotResponse {

    private UUID snapshotId;
    private String contentType;
    private Long contentId;
    private Integer versionNumber;
    private String data;
    private Instant publishedAt;
    private Long publishedById;
    private String snapshotHash;
}
