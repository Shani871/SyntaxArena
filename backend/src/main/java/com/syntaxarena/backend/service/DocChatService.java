package com.syntaxarena.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.syntaxarena.backend.model.DocChatRequest;
import com.syntaxarena.backend.model.DocChatResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class DocChatService {

    private static final Logger log = LoggerFactory.getLogger(DocChatService.class);

    // Detects requests such as "create a document about ..."
    private static final Pattern CREATE_DOC_PATTERN = Pattern.compile(
            "(create|make|generate|write|build|draft)\\s+(a\\s+)?(new\\s+)?(document|doc|documentation|guide|tutorial|article)\\b",
            Pattern.CASE_INSENSITIVE);

    private final AiChatClient aiChatClient;

    public DocChatService(AiChatClient aiChatClient) {
        this.aiChatClient = aiChatClient;
    }

    public DocChatResponse chat(DocChatRequest request) {
        boolean isCreateDocRequest = CREATE_DOC_PATTERN.matcher(request.getMessage()).find();

        List<Map<String, Object>> messages = new ArrayList<>();
        messages.add(AiChatClient.message("system",
                isCreateDocRequest ? buildDocCreationPrompt(request.getMessage()) : buildQAPrompt(request.getDocumentContent())));

        // Chat history only matters for Q&A, not for document creation.
        if (!isCreateDocRequest && request.getHistory() != null) {
            for (DocChatRequest.ChatHistoryItem item : request.getHistory()) {
                if (item == null || item.getRole() == null || item.getText() == null || item.getText().isBlank()) {
                    continue;
                }
                messages.add(AiChatClient.message(ChatRoles.normalize(item.getRole()), item.getText()));
            }
        }
        messages.add(AiChatClient.message("user", request.getMessage()));

        AiChatClient.Options options = isCreateDocRequest
                ? AiChatClient.Options.of(0.8, 4096)
                : AiChatClient.Options.of(0.7, 2048);
        String content = aiChatClient.complete(messages, options);

        return isCreateDocRequest ? parseDocCreationResponse(content) : new DocChatResponse(content);
    }

    private String buildDocCreationPrompt(String userRequest) {
        return "You are an expert technical documentation writer.\n\n" +
                "TASK: Create a comprehensive, well-structured technical document based on the user's request.\n\n" +
                "CRITICAL: You MUST return a valid JSON object with this EXACT structure:\n" +
                "{\n" +
                "  \"title\": \"Short descriptive title (2-5 words)\",\n" +
                "  \"category\": \"One of: Getting Started, Core Concepts, Advanced Topics, Reference, Tutorials\",\n" +
                "  \"content\": \"Full document content with proper formatting\"\n" +
                "}\n\n" +
                "DOCUMENT STRUCTURE REQUIREMENTS:\n" +
                "The content field MUST include these sections (use \\n for newlines):\n\n" +
                "1. OVERVIEW - Brief introduction explaining what this topic is (2-3 sentences)\n\n" +
                "2. KEY CONCEPTS - List 3-5 main concepts with bullet points:\n" +
                "   - Concept 1: Brief explanation\n" +
                "   - Concept 2: Brief explanation\n\n" +
                "3. HOW IT WORKS - Step-by-step explanation or workflow\n\n" +
                "4. EXAMPLE - A practical code example or use case\n\n" +
                "5. BEST PRACTICES - 3-5 tips or recommendations\n\n" +
                "6. SUMMARY - 1-2 sentence conclusion\n\n" +
                "FORMATTING RULES:\n" +
                "- Use ## for section headers\n" +
                "- Use - for bullet points\n" +
                "- Use ``` for code blocks\n" +
                "- Use **bold** for important terms\n" +
                "- Each section should be separated by a blank line (\\n\\n)\n\n" +
                "EXAMPLE OUTPUT FORMAT:\n" +
                "{\n" +
                "  \"title\": \"REST API Basics\",\n" +
                "  \"category\": \"Core Concepts\",\n" +
                "  \"content\": \"## Overview\\n\\nREST APIs are... description here.\\n\\n## Key Concepts\\n\\n- **Endpoints**: URL paths...\\n- **Methods**: GET, POST...\\n\\n## How It Works\\n\\n1. Client sends request...\\n2. Server processes...\\n\\n## Example\\n\\n```javascript\\nfetch('/api/users')...\\n```\\n\\n## Best Practices\\n\\n- Use proper status codes\\n- Version your APIs\\n\\n## Summary\\n\\nREST APIs provide...\"\n"
                +
                "}\n\n" +
                "IMPORTANT: Return ONLY the JSON object. No markdown code blocks around it. No explanations before or after.";
    }

    private String buildQAPrompt(String documentContent) {
        return String.format(
                "You are an intelligent documentation assistant.\n" +
                        "Your goal is to answer questions based strictly on the provided DOCUMENT_CONTEXT.\n\n" +
                        "DOCUMENT_CONTEXT:\n\"\"\"\n%s\n\"\"\"\n\n" +
                        "RULES:\n" +
                        "1. Answer users' questions using the context above.\n" +
                        "2. If the answer is not in the context, say \"I cannot find that information in the current document.\"\n"
                        +
                        "3. Be concise and helpful.\n" +
                        "4. Format responses clearly with bullet points when appropriate.",
                documentContent != null ? documentContent : "");
    }

    private DocChatResponse parseDocCreationResponse(String text) {
        try {
            JsonNode docNode = aiChatClient.readJson(text, '{');
            String title = docNode.path("title").asText("Untitled Document");
            String category = docNode.path("category").asText("Uncategorized");
            String content = docNode.path("content").asText("");
            if (content.isBlank()) {
                throw new AiServiceException("Generated document was empty.");
            }
            return new DocChatResponse("Document \"" + title + "\" created successfully!", "CREATE_DOC", title, category, content);
        } catch (AiServiceException e) {
            log.info("Could not parse generated document: {}", e.getMessage());
            return new DocChatResponse(
                    "I generated the content but couldn't format it as a document. Here's what I created:\n\n" + text);
        }
    }
}
