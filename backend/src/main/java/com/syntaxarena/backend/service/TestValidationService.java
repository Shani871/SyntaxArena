package com.syntaxarena.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.syntaxarena.backend.model.TestValidationRequest;
import com.syntaxarena.backend.model.TestValidationResponse;
import com.syntaxarena.backend.model.TestValidationResponse.TestResult;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
public class TestValidationService {

    private final AiChatClient aiChatClient;

    public TestValidationService(AiChatClient aiChatClient) {
        this.aiChatClient = aiChatClient;
    }

    /**
     * Asks the AI judge to evaluate the solution against generated test cases.
     *
     * @throws AiServiceException when no trustworthy verdict could be produced;
     *                            we never invent a pass/fail result.
     */
    public TestValidationResponse validateSolution(TestValidationRequest request) {
        String content = aiChatClient.complete(createValidationPrompt(request),
                new AiChatClient.Options(0.3, 0.9, 4096, true));
        return parseValidationResponse(content);
    }

    private String createValidationPrompt(TestValidationRequest request) {
        return String.format(
                "You are a code judge. Analyze the following solution and determine if it correctly solves the problem.\n\n"
                        +
                        "PROBLEM DESCRIPTION:\n%s\n\n" +
                        "EXPECTED BEHAVIOR:\n%s\n\n" +
                        "USER'S CODE (%s):\n```\n%s\n```\n\n" +
                        "INSTRUCTIONS:\n" +
                        "1. Generate 5 test cases for this problem (mix of basic, edge cases, and complex cases)\n" +
                        "2. Mentally trace through the user's code for each test case\n" +
                        "3. Determine if each test case would pass or fail\n" +
                        "4. Provide constructive feedback\n\n" +
                        "Return ONLY a valid JSON object (no markdown) with this exact structure:\n" +
                        "{\n" +
                        "  \"allPassed\": boolean,\n" +
                        "  \"passedCount\": number,\n" +
                        "  \"totalCount\": number,\n" +
                        "  \"results\": [\n" +
                        "    {\n" +
                        "      \"testNumber\": number,\n" +
                        "      \"input\": \"string description of input\",\n" +
                        "      \"expected\": \"expected output\",\n" +
                        "      \"actual\": \"what the code would produce\",\n" +
                        "      \"passed\": boolean\n" +
                        "    }\n" +
                        "  ],\n" +
                        "  \"feedback\": \"constructive feedback string\"\n" +
                        "}",
                request.getProblemDescription(),
                request.getExpectedBehavior() != null ? request.getExpectedBehavior()
                        : "Solve the problem as described",
                request.getLanguage(),
                request.getCode());
    }

    private TestValidationResponse parseValidationResponse(String content) {
        JsonNode validationNode = aiChatClient.readJson(content, '{');

        List<TestResult> results = new ArrayList<>();
        for (JsonNode node : validationNode.path("results")) {
            results.add(new TestResult(
                    node.path("testNumber").asInt(results.size() + 1),
                    node.path("input").asText(""),
                    node.path("expected").asText(""),
                    node.path("actual").asText(""),
                    node.path("passed").asBoolean(false)));
        }
        if (results.isEmpty()) {
            throw new AiServiceException("The judge did not return any test results. Please try again.");
        }

        // Derive the totals from the individual results so the summary can never contradict them.
        int passedCount = (int) results.stream().filter(TestResult::isPassed).count();
        int totalCount = results.size();
        String feedback = validationNode.path("feedback").asText("No feedback provided.");
        return new TestValidationResponse(passedCount == totalCount, passedCount, totalCount, results, feedback);
    }
}
