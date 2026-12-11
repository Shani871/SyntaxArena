package com.syntaxarena.backend.controller;

import com.syntaxarena.backend.model.ExecutionRequest;
import com.syntaxarena.backend.model.ExecutionResponse;
import com.syntaxarena.backend.service.ExecutionService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class ExecutionController {

    private final ExecutionService executionService;

    public ExecutionController(ExecutionService executionService) {
        this.executionService = executionService;
    }

    @PostMapping("/execute")
    public ExecutionResponse execute(@Valid @RequestBody ExecutionRequest request) {
        return executionService.executeCode(request);
    }
}
