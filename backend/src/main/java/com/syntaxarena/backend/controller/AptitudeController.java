package com.syntaxarena.backend.controller;

import com.syntaxarena.backend.model.AptitudeRequest;
import com.syntaxarena.backend.model.AptitudeResponse;
import com.syntaxarena.backend.service.AptitudeService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class AptitudeController {

    private final AptitudeService aptitudeService;

    public AptitudeController(AptitudeService aptitudeService) {
        this.aptitudeService = aptitudeService;
    }

    @PostMapping("/generate-aptitude")
    public AptitudeResponse generateAptitude(@Valid @RequestBody AptitudeRequest request) {
        return aptitudeService.generateQuestions(request);
    }
}
