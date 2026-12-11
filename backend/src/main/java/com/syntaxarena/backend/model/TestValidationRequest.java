package com.syntaxarena.backend.model;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class TestValidationRequest {
    @NotBlank(message = "code is required")
    @Size(max = 50000)
    private String code;
    @Size(max = 20)
    private String language;
    @NotBlank(message = "problemDescription is required")
    @Size(max = 20000)
    private String problemDescription;
    @Size(max = 5000)
    private String expectedBehavior;

    public TestValidationRequest() {
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public String getLanguage() {
        return language;
    }

    public void setLanguage(String language) {
        this.language = language;
    }

    public String getProblemDescription() {
        return problemDescription;
    }

    public void setProblemDescription(String problemDescription) {
        this.problemDescription = problemDescription;
    }

    public String getExpectedBehavior() {
        return expectedBehavior;
    }

    public void setExpectedBehavior(String expectedBehavior) {
        this.expectedBehavior = expectedBehavior;
    }
}
