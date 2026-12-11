package com.syntaxarena.backend.model;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class CodeStoryRequest {
    @NotBlank(message = "code is required")
    @Size(max = 20000)
    private String code;
    @Size(max = 30)
    private String language;

    public CodeStoryRequest() {
    }

    public CodeStoryRequest(String code, String language) {
        this.code = code;
        this.language = language;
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
}
