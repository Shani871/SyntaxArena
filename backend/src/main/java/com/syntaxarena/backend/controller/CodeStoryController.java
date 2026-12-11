package com.syntaxarena.backend.controller;

import com.syntaxarena.backend.model.CodeStoryRequest;
import com.syntaxarena.backend.model.CodeStoryResponse;
import com.syntaxarena.backend.service.CodeStoryService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class CodeStoryController {

    private final CodeStoryService codeStoryService;

    public CodeStoryController(CodeStoryService codeStoryService) {
        this.codeStoryService = codeStoryService;
    }

    @PostMapping("/generate-code-story")
    public CodeStoryResponse generateCodeStory(@Valid @RequestBody CodeStoryRequest request) {
        return codeStoryService.generateCodeStory(request);
    }
}
