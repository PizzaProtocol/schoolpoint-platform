package ru.ildar.schoolpoint.navigation.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.Collections;
import java.util.List;

public record NavigationResponse(
    @JsonProperty("tree") List<NavigationNodeResponse> tree,
    long version
) {
    public NavigationResponse {
        tree = tree == null ? Collections.emptyList() : List.copyOf(tree);
    }
}
