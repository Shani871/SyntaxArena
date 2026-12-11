package com.syntaxarena.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.syntaxarena.backend.model.QuestionRequest;
import com.syntaxarena.backend.model.QuestionResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
public class QuestionService {

    private static final Logger log = LoggerFactory.getLogger(QuestionService.class);

    private final AiChatClient aiChatClient;

    public QuestionService(AiChatClient aiChatClient) {
        this.aiChatClient = aiChatClient;
    }

    /**
     * Generates a fresh coding problem. When the AI is unavailable or returns
     * something unusable, a curated problem (with a runnable Java test harness)
     * is returned instead.
     */
    public QuestionResponse generateQuestion(QuestionRequest request) {
        try {
            String content = aiChatClient.complete(createPrompt(request),
                    new AiChatClient.Options(1.0, 1.0, 8192, true));
            QuestionResponse parsed = parseQuestion(content);
            if (parsed != null) {
                return parsed;
            }
            log.warn("AI returned an unusable question; using fallback.");
        } catch (AiServiceException e) {
            log.warn("Question generation failed: {}. Using fallback.", e.getMessage());
        }
        return getFallbackQuestion(request.getDifficulty());
    }

    private QuestionResponse getFallbackQuestion(String difficulty) {
        if (difficulty == null)
            difficulty = "Medium";
        switch (difficulty.toLowerCase()) {
            case "easy":
                return new QuestionResponse(
                        "Two Sum",
                        "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.",
                        List.of("Input: nums = [2,7,11,15], target = 9 -> Output: [0,1]",
                                "Input: nums = [3,2,4], target = 6 -> Output: [1,2]"),
                        "public class Solution {\n    public int[] twoSum(int[] nums, int target) {\n        // Write your code here\n        return new int[]{};\n    }\n}",
                        // Test Harness for Two Sum
                        "import java.util.Arrays;\n" +
                                "public class Main {\n" +
                                "    public static void main(String[] args) {\n" +
                                "        Solution sol = new Solution();\n" +
                                "        boolean pass = true;\n" +
                                "        if (!Arrays.equals(sol.twoSum(new int[]{2,7,11,15}, 9), new int[]{0,1})) pass = false;\n"
                                +
                                "        if (!Arrays.equals(sol.twoSum(new int[]{3,2,4}, 6), new int[]{1,2})) pass = false;\n"
                                +
                                "        System.out.println(pass ? \"Test Passed\" : \"Test Failed\");\n" +
                                "    }\n" +
                                "}");
            case "hard":
                return new QuestionResponse(
                        "Trapping Rain Water",
                        "Given n non-negative integers representing an elevation map where the width of each bar is 1, compute how much water it can trap after raining.",
                        List.of("Input: height = [0,1,0,2,1,0,1,3,2,1,2,1] -> Output: 6",
                                "Input: height = [4,2,0,3,2,5] -> Output: 9"),
                        "public class Solution {\n    public int trap(int[] height) {\n        // Write your code here\n        return 0;\n    }\n}",
                        // Test Harness for Trap Rain Water
                        "public class Main {\n" +
                                "    public static void main(String[] args) {\n" +
                                "        Solution sol = new Solution();\n" +
                                "        boolean pass = true;\n" +
                                "        if (sol.trap(new int[]{0,1,0,2,1,0,1,3,2,1,2,1}) != 6) pass = false;\n" +
                                "        if (sol.trap(new int[]{4,2,0,3,2,5}) != 9) pass = false;\n" +
                                "        System.out.println(pass ? \"Test Passed\" : \"Test Failed\");\n" +
                                "    }\n" +
                                "}");
            case "medium":
            default:
                return new QuestionResponse(
                        "Longest Substring Without Repeating Characters",
                        "Given a string s, find the length of the longest substring without repeating characters.",
                        List.of("Input: s = \"abcabcbb\" -> Output: 3", "Input: s = \"bbbbb\" -> Output: 1"),
                        "public class Solution {\n    public int lengthOfLongestSubstring(String s) {\n        // Write your code here\n        return 0;\n    }\n}",
                        // Test Harness for Longest Substring
                        "public class Main {\n" +
                                "    public static void main(String[] args) {\n" +
                                "        Solution sol = new Solution();\n" +
                                "        boolean pass = true;\n" +
                                "        if (sol.lengthOfLongestSubstring(\"abcabcbb\") != 3) pass = false;\n" +
                                "        if (sol.lengthOfLongestSubstring(\"bbbbb\") != 1) pass = false;\n" +
                                "        System.out.println(pass ? \"Test Passed\" : \"Test Failed\");\n" +
                                "    }\n" +
                                "}");
        }
    }

    private String createPrompt(QuestionRequest request) {
        String uniqueId = java.util.UUID.randomUUID().toString();
        return String.format(
                "Generate a UNIQUE, CREATIVE, and NEW coding interview question. Do not repeat common examples. " +
                        "Topic: %s. " +
                        "Difficulty: %s. " +
                        "Language: %s. " +
                        "Request ID: %s (Ensure this request produces a different result than previous ones). " +
                        "Return ONLY a JSON object with fields: title, description, examples (array of strings), starterCode. "
                        +
                        "Do not use markdown formatting in the response.",
                request.getTopic(), request.getDifficulty(), request.getLanguage(), uniqueId);
    }

    private QuestionResponse parseQuestion(String content) {
        JsonNode questionNode;
        try {
            questionNode = aiChatClient.readJson(content, '{');
        } catch (AiServiceException e) {
            return null;
        }

        String title = questionNode.path("title").asText("").trim();
        String description = questionNode.path("description").asText("").trim();
        if (title.isEmpty() || description.isEmpty()) {
            return null;
        }

        List<String> examples = new ArrayList<>();
        for (JsonNode node : questionNode.path("examples")) {
            examples.add(node.isValueNode() ? node.asText() : node.toString());
        }

        // AI-generated problems have no executable harness; they are judged by validation instead.
        return new QuestionResponse(title, description, examples, questionNode.path("starterCode").asText(""), "");
    }
}
