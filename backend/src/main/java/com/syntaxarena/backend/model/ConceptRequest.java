package com.syntaxarena.backend.model;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class ConceptRequest {
    @NotBlank(message = "concept is required")
    @Size(max = 200)
    private String concept;
    @Size(max = 40)
    private String language;
    @Size(max = 30)
    private String level; // Beginner, Intermediate, Advanced

    public ConceptRequest() {
    }

    public ConceptRequest(String concept, String language, String level) {
        this.concept = concept;
        this.language = language;
        this.level = level;
    }

    public String getConcept() {
        return concept;
    }

    public void setConcept(String concept) {
        this.concept = concept;
    }

    public String getLanguage() {
        return language;
    }

    public void setLanguage(String language) {
        this.language = language;
    }

    public String getLevel() {
        return level;
    }

    public void setLevel(String level) {
        this.level = level;
    }
}
