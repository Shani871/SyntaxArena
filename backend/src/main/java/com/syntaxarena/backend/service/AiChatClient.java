package com.syntaxarena.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Shared client for the OpenAI-compatible NVIDIA chat completions API.
 * Every AI-backed service goes through this class so that timeouts, auth,
 * error handling and response cleanup behave the same everywhere.
 */
@Component
public class AiChatClient {

    private static final Logger log = LoggerFactory.getLogger(AiChatClient.class);
    private static final Pattern THINK_BLOCK = Pattern.compile("(?s)<think>.*?</think>");

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final String apiKey;
    private final String baseUrl;
    private final String model;
    private final Duration requestTimeout;

    public AiChatClient(
            ObjectMapper objectMapper,
            @Value("${app.ai.api-key:}") String apiKey,
            @Value("${app.ai.base-url:https://integrate.api.nvidia.com/v1}") String baseUrl,
            @Value("${app.ai.model:nvidia/nemotron-3-nano-30b-a3b}") String model,
            @Value("${app.ai.timeout-seconds:90}") long timeoutSeconds) {
        this.objectMapper = objectMapper;
        this.apiKey = apiKey;
        this.baseUrl = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        this.model = model;
        this.requestTimeout = Duration.ofSeconds(timeoutSeconds);
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(15))
                .build();
    }

    public boolean isConfigured() {
        return apiKey != null && !apiKey.isBlank();
    }

    /** Options for a single completion call. */
    public record Options(double temperature, double topP, int maxTokens, boolean enableThinking) {
        public static Options of(double temperature, int maxTokens) {
            return new Options(temperature, 1.0, maxTokens, false);
        }
    }

    /** Builds a chat message map in the OpenAI format. */
    public static Map<String, Object> message(String role, String content) {
        Map<String, Object> message = new HashMap<>();
        message.put("role", role);
        message.put("content", content == null ? "" : content);
        return message;
    }

    /** Convenience method for a single user prompt. */
    public String complete(String prompt, Options options) {
        return complete(List.of(message("user", prompt)), options);
    }

    /**
     * Sends the messages and returns the assistant's text with any reasoning
     * ({@code <think>}) blocks removed.
     *
     * @throws AiServiceException when the API is not configured, unreachable,
     *                            or returns an unusable response.
     */
    public String complete(List<Map<String, Object>> messages, Options options) {
        if (!isConfigured()) {
            throw new AiServiceException("The AI service is not configured on the server.");
        }

        Map<String, Object> payload = new HashMap<>();
        payload.put("model", model);
        payload.put("messages", new ArrayList<>(messages));
        payload.put("temperature", options.temperature());
        payload.put("top_p", options.topP());
        payload.put("max_tokens", options.maxTokens());
        payload.put("stream", false);
        if (options.enableThinking()) {
            payload.put("chat_template_kwargs", Map.of("enable_thinking", true));
        }

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(baseUrl + "/chat/completions"))
                    .timeout(requestTimeout)
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(payload)))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                log.warn("AI API returned HTTP {}: {}", response.statusCode(), abbreviate(response.body(), 500));
                throw new AiServiceException("The AI service returned an error (HTTP " + response.statusCode() + ").");
            }

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode choices = root.path("choices");
            if (!choices.isArray() || choices.isEmpty()) {
                throw new AiServiceException("The AI service returned an empty response.");
            }
            String content = choices.get(0).path("message").path("content").asText("");
            content = THINK_BLOCK.matcher(content).replaceAll("").trim();
            if (content.isEmpty()) {
                throw new AiServiceException("The AI service returned an empty response.");
            }
            return content;
        } catch (IOException e) {
            log.warn("AI API call failed: {}", e.getMessage());
            throw new AiServiceException("The AI service is unreachable right now.", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AiServiceException("The AI request was interrupted.", e);
        }
    }

    /**
     * Returns the outermost JSON object or array found in the text, ignoring
     * markdown fences or prose around it.
     *
     * @param open '{' for an object, '[' for an array
     */
    public static String extractJson(String text, char open) {
        if (text == null) {
            return null;
        }
        char close = open == '{' ? '}' : ']';
        int start = text.indexOf(open);
        int end = text.lastIndexOf(close);
        if (start < 0 || end <= start) {
            return null;
        }
        return text.substring(start, end + 1);
    }

    /** Reads the JSON payload found in an AI response, or throws. */
    public JsonNode readJson(String text, char open) {
        String json = extractJson(text, open);
        if (json == null) {
            throw new AiServiceException("The AI response did not contain valid JSON.");
        }
        try {
            return objectMapper.readTree(json);
        } catch (IOException e) {
            throw new AiServiceException("The AI response did not contain valid JSON.", e);
        }
    }

    private static String abbreviate(String value, int max) {
        if (value == null || value.length() <= max) {
            return value;
        }
        return value.substring(0, max) + "...";
    }
}
