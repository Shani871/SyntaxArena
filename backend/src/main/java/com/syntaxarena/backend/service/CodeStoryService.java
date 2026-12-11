package com.syntaxarena.backend.service;

import com.syntaxarena.backend.model.CodeStoryRequest;
import com.syntaxarena.backend.model.CodeStoryResponse;
import org.springframework.stereotype.Service;

/** Explains a code snippet as a short beginner-friendly story. */
@Service
public class CodeStoryService {

    private final AiChatClient aiChatClient;

    public CodeStoryService(AiChatClient aiChatClient) {
        this.aiChatClient = aiChatClient;
    }

    public CodeStoryResponse generateCodeStory(CodeStoryRequest request) {
        String prompt = String.format(
                "Read the following code and explain exactly what it does in the form of a simple story.%n" +
                        "Language: %s%n" +
                        "Target Audience: Beginner Developer%n%n" +
                        "Code:%n%s%n%n" +
                        "Output Format:%n" +
                        "A short narrative story (max 200 words) where the code elements are characters or objects.",
                request.getLanguage() == null ? "unspecified" : request.getLanguage(),
                request.getCode());

        return new CodeStoryResponse(aiChatClient.complete(prompt, AiChatClient.Options.of(0.8, 2048)));
    }
}
