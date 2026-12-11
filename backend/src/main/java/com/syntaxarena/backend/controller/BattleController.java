package com.syntaxarena.backend.controller;

import com.syntaxarena.backend.model.TestValidationRequest;
import com.syntaxarena.backend.model.TestValidationResponse;
import com.syntaxarena.backend.service.TestValidationService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class BattleController {

    private final TestValidationService testValidationService;

    public BattleController(TestValidationService testValidationService) {
        this.testValidationService = testValidationService;
    }

    /**
     * Validates a user's solution against the problem.
     * Returns test results with pass/fail status for each test case.
     */
    @PostMapping("/validate-solution")
    public TestValidationResponse validateSolution(@Valid @RequestBody TestValidationRequest request) {
        return testValidationService.validateSolution(request);
    }
}
