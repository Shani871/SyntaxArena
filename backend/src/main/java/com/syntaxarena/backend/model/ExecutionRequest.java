package com.syntaxarena.backend.model;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class ExecutionRequest {
    @NotBlank(message = "language is required")
    @Size(max = 20)
    private String language;
    @NotBlank(message = "code is required")
    @Size(max = 50000)
    private String code;
    @Size(max = 50000)
    private String testHarness; // Optional test harness code to run

    public String getLanguage() {
        return language;
    }

    public void setLanguage(String language) {
        this.language = language;
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public String getTestHarness() {
        return testHarness;
    }

    public void setTestHarness(String testHarness) {
        this.testHarness = testHarness;
    }
}
