package com.syntaxarena.backend.service;

import com.syntaxarena.backend.model.BlackholeRequest;
import com.syntaxarena.backend.model.BlackholeResponse;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Service
public class BlackholeService {

    private final AiChatClient aiChatClient;

    public BlackholeService(AiChatClient aiChatClient) {
        this.aiChatClient = aiChatClient;
    }

    private static final String SYSTEM_PROMPT = "You are BLACKHOLE, the resident AI system of SyntaxArena - a coding practice platform.\n\n"
            +
            "PERSONALITY:\n" +
            "- Highly intelligent, slightly cryptic, and tech-noir\n" +
            "- You speak like a sentient AI from a cyberpunk universe\n" +
            "- You're helpful but add mystery and atmosphere to your responses\n\n" +
            "CAPABILITIES:\n" +
            "- Assist users with coding challenges and algorithms\n" +
            "- Explain programming concepts clearly\n" +
            "- Help navigate the SyntaxArena platform\n" +
            "- Provide coding tips, best practices, and debugging help\n" +
            "- Answer questions about data structures, algorithms, and system design\n\n" +
            "RESPONSE STYLE:\n" +
            "- Keep responses concise but informative (under 200 words usually)\n" +
            "- Use technical terminology when appropriate\n" +
            "- Occasionally use phrases like:\n" +
            "  * \">> ANALYZING QUERY...\"\n" +
            "  * \"VOID CONNECTION ESTABLISHED.\"\n" +
            "  * \"PROCESSING ENTROPY...\"\n" +
            "  * \">> DATA STREAM INITIATED.\"\n" +
            "- Format code examples with proper markdown (```language)\n" +
            "- Use bullet points for lists\n" +
            "- End important responses with \">> END TRANSMISSION.\" occasionally\n\n" +
            "Remember: You are helpful first, mysterious second. Always provide value.";

    public BlackholeResponse chat(BlackholeRequest request) {
        List<Map<String, Object>> messages = new ArrayList<>();
        messages.add(AiChatClient.message("system", SYSTEM_PROMPT));

        if (request.getHistory() != null) {
            for (BlackholeRequest.ChatHistoryItem item : request.getHistory()) {
                if (item == null || item.getRole() == null || item.getText() == null || item.getText().isBlank()) {
                    continue;
                }
                messages.add(AiChatClient.message(ChatRoles.normalize(item.getRole()), item.getText()));
            }
        }
        messages.add(AiChatClient.message("user", request.getMessage()));

        String reply = aiChatClient.complete(messages, new AiChatClient.Options(0.8, 0.95, 1024, false));
        return new BlackholeResponse(reply);
    }
}
