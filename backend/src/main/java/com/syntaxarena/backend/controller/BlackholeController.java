package com.syntaxarena.backend.controller;

import com.syntaxarena.backend.model.BlackholeRequest;
import com.syntaxarena.backend.model.BlackholeResponse;
import com.syntaxarena.backend.service.BlackholeService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class BlackholeController {

    private final BlackholeService blackholeService;

    public BlackholeController(BlackholeService blackholeService) {
        this.blackholeService = blackholeService;
    }

    @PostMapping("/blackhole")
    public BlackholeResponse chat(@Valid @RequestBody BlackholeRequest request) {
        return blackholeService.chat(request);
    }
}
