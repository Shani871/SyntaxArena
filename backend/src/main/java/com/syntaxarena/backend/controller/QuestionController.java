package com.syntaxarena.backend.controller;

import com.syntaxarena.backend.model.QuestionRequest;
import com.syntaxarena.backend.model.QuestionResponse;
import com.syntaxarena.backend.service.QuestionService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class QuestionController {

    private final QuestionService questionService;

    public QuestionController(QuestionService questionService) {
        this.questionService = questionService;
    }

    @PostMapping("/generate-question")
    public QuestionResponse generateQuestion(@Valid @RequestBody QuestionRequest request) {
        return questionService.generateQuestion(request);
    }
}
