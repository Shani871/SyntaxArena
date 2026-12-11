package com.syntaxarena.backend.controller;

import com.syntaxarena.backend.model.DocChatRequest;
import com.syntaxarena.backend.model.DocChatResponse;
import com.syntaxarena.backend.service.DocChatService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class DocChatController {

    private final DocChatService docChatService;

    public DocChatController(DocChatService docChatService) {
        this.docChatService = docChatService;
    }

    @PostMapping("/doc-chat")
    public DocChatResponse chat(@Valid @RequestBody DocChatRequest request) {
        return docChatService.chat(request);
    }
}
