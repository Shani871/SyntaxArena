package com.syntaxarena.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.syntaxarena.backend.model.ConceptRequest;
import com.syntaxarena.backend.model.ConceptResponse;
import com.syntaxarena.backend.model.ExecutionFlowRequest;
import com.syntaxarena.backend.model.ExecutionFlowResponse;
import com.syntaxarena.backend.model.ExecutionFlowResponse.VisualizerStep;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class NvidiaVisualizerService {

    private final AiChatClient aiChatClient;

    public NvidiaVisualizerService(AiChatClient aiChatClient) {
        this.aiChatClient = aiChatClient;
    }

    public ExecutionFlowResponse visualizeExecution(ExecutionFlowRequest request) {
        String prompt = String.format(
                "You are a code execution visualizer. Analyze this %s code step by step.%n%n" +
                        "Code:%n```%n%s%n```%n%n" +
                        "Instructions:%n" +
                        "1. Return ONLY a valid JSON array of objects.%n" +
                        "2. Each object must obey this schema: { \"step\": number, \"line\": number, \"description\": string, \"variables\": { \"varName\": \"value\" } }%n" +
                        "3. 'line' is the 1-based line number being executed.%n" +
                        "4. 'variables' should show valid variable state at that step.%n" +
                        "5. Do NOT include any text outside the JSON block.%n",
                request.getLanguage() == null ? "source" : request.getLanguage(),
                request.getCode());

        String content = aiChatClient.complete(prompt, AiChatClient.Options.of(0.2, 2048));
        JsonNode stepsNode = aiChatClient.readJson(content, '[');

        List<VisualizerStep> steps = new ArrayList<>();
        for (JsonNode node : stepsNode) {
            Map<String, String> variables = new LinkedHashMap<>();
            node.path("variables").fields().forEachRemaining(entry -> variables.put(entry.getKey(),
                    entry.getValue().isValueNode() ? entry.getValue().asText() : entry.getValue().toString()));
            steps.add(new VisualizerStep(
                    node.path("step").asInt(steps.size() + 1),
                    node.path("line").asInt(0),
                    node.path("description").asText(""),
                    variables));
        }
        if (steps.isEmpty()) {
            throw new AiServiceException("The AI could not produce execution steps for this code.");
        }
        return new ExecutionFlowResponse(steps);
    }

    public ConceptResponse simplifyConcept(ConceptRequest request) {
        String prompt = String.format(
                "Explain the concept \"%s\" simply for a %s level student.%n%n" +
                        "Instructions:%n" +
                        "1. Use %s language%n" +
                        "2. Start with a simple analogy (like cooking or driving)%n" +
                        "3. Keep it under 100 words%n" +
                        "4. Be clear and direct%n" +
                        "5. No complex jargon",
                request.getConcept(),
                request.getLevel() == null ? "Beginner" : request.getLevel(),
                request.getLanguage() == null ? "English" : request.getLanguage());

        return new ConceptResponse(aiChatClient.complete(prompt, AiChatClient.Options.of(0.7, 1024)));
    }
}
