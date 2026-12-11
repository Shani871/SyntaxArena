package com.syntaxarena.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.syntaxarena.backend.model.AptitudeQuestion;
import com.syntaxarena.backend.model.AptitudeRequest;
import com.syntaxarena.backend.model.AptitudeResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
public class AptitudeService {

    private static final Logger log = LoggerFactory.getLogger(AptitudeService.class);

    private final AiChatClient aiChatClient;

    public AptitudeService(AiChatClient aiChatClient) {
        this.aiChatClient = aiChatClient;
    }

    public AptitudeResponse generateQuestions(AptitudeRequest request) {
        try {
            String content = aiChatClient.complete(createPrompt(request), AiChatClient.Options.of(0.9, 4096));
            List<AptitudeQuestion> questions = parseQuestions(content);
            if (!questions.isEmpty()) {
                return new AptitudeResponse(questions);
            }
            log.warn("AI returned no usable aptitude questions; using fallback set.");
        } catch (AiServiceException e) {
            log.warn("Aptitude generation failed: {}. Using fallback set.", e.getMessage());
        }
        return getFallbackQuestions(request.getTopic(), request.getDifficulty());
    }

    private String createPrompt(AptitudeRequest request) {
        String uniqueId = java.util.UUID.randomUUID().toString();
        long timestamp = System.currentTimeMillis();

        return String.format(
                "You are an AI aptitude question generator for a logic-first assessment platform.\n\n" +
                        "Your task:\n" +
                        "Generate UNIQUE aptitude questions every time.\n" +
                        "Do NOT repeat previously common or standard questions.\n" +
                        "Focus on reasoning, logic, and thinking process rather than memorized formulas.\n\n" +
                        "Rules:\n" +
                        "1. Each question must be freshly generated with different numbers, scenarios, or logic paths.\n"
                        +
                        "2. Avoid textbook or frequently repeated aptitude questions.\n" +
                        "3. Questions must require reasoning, not direct formula recall.\n" +
                        "4. Provide ONE correct answer.\n" +
                        "5. Provide 3 plausible distractor options.\n" +
                        "6. Include a short explanation for the correct answer.\n" +
                        "7. Avoid revealing patterns that allow easy guessing.\n" +
                        "8. Do NOT reuse structures from earlier questions.\n\n" +
                        "Question Types (rotate randomly):\n" +
                        "- Logical reasoning\n" +
                        "- Analytical reasoning\n" +
                        "- Pattern recognition\n" +
                        "- Scenario-based problem solving\n" +
                        "- Numerical reasoning with logic\n" +
                        "- Real-world aptitude situations\n\n" +
                        "Generate %d aptitude questions.\n\n" +
                        "Difficulty Level: %s\n" +
                        "Category: %s\n" +
                        "Request ID: %s\n" +
                        "Timestamp: %d\n\n" +
                        "Return output strictly as a JSON array with this structure (NO markdown, raw JSON only):\n" +
                        "[\n" +
                        "  {\n" +
                        "    \"text\": \"question text here\",\n" +
                        "    \"options\": [\"Option A\", \"Option B\", \"Option C\", \"Option D\"],\n" +
                        "    \"correctAnswer\": 0,\n" +
                        "    \"explanation\": \"short logical explanation\",\n" +
                        "    \"difficulty\": \"%s\",\n" +
                        "    \"skillTested\": \"skill name\"\n" +
                        "  }\n" +
                        "]\n" +
                        "correctAnswer is 0-indexed (0=first option, 1=second, etc.)",
                request.getNumberOfQuestions(),
                request.getDifficulty(),
                request.getTopic(),
                uniqueId,
                timestamp,
                request.getDifficulty());
    }

    private List<AptitudeQuestion> parseQuestions(String content) {
        List<AptitudeQuestion> questions = new ArrayList<>();
        JsonNode questionsArray;
        try {
            questionsArray = aiChatClient.readJson(content, '[');
        } catch (AiServiceException e) {
            return questions;
        }

        int id = 1;
        for (JsonNode qNode : questionsArray) {
            List<String> options = new ArrayList<>();
            for (JsonNode opt : qNode.path("options")) {
                options.add(opt.asText());
            }
            int correctAnswer = qNode.path("correctAnswer").asInt(-1);
            String text = qNode.path("text").asText("").trim();
            // Skip malformed questions instead of showing broken ones to the user.
            if (text.isEmpty() || options.size() < 2 || correctAnswer < 0 || correctAnswer >= options.size()) {
                continue;
            }
            questions.add(new AptitudeQuestion(id++, text, options, correctAnswer,
                    qNode.path("explanation").asText(""),
                    qNode.path("difficulty").asText("medium"),
                    qNode.path("skillTested").asText("")));
        }
        return questions;
    }

    private AptitudeResponse getFallbackQuestions(String category, String difficulty) {
        List<AptitudeQuestion> fallbackQuestions = new ArrayList<>();

        // Logic-focused fallback questions
        fallbackQuestions.add(new AptitudeQuestion(1,
                "If 5 machines can produce 5 widgets in 5 minutes, how long would it take 100 machines to produce 100 widgets?",
                List.of("5 minutes", "100 minutes", "20 minutes", "1 minute"),
                0,
                "Each machine produces 1 widget in 5 minutes. So 100 machines would produce 100 widgets in 5 minutes (not faster, since each still takes 5 min per widget).",
                difficulty,
                "Logical reasoning with rate problems"));

        fallbackQuestions.add(new AptitudeQuestion(2,
                "A bat and a ball together cost $1.10. The bat costs $1.00 more than the ball. How much does the ball cost?",
                List.of("$0.10", "$0.05", "$0.15", "$0.01"),
                1,
                "If ball = x, then bat = x + 1.00. So x + (x + 1.00) = 1.10, meaning 2x = 0.10, so x = $0.05.",
                difficulty,
                "Algebraic reasoning"));

        fallbackQuestions.add(new AptitudeQuestion(3,
                "In a race, you overtake the person in 2nd place. What position are you in now?",
                List.of("1st place", "2nd place", "3rd place", "It depends"),
                1,
                "If you overtake the 2nd place person, you take their position, which is 2nd place (not 1st).",
                difficulty,
                "Logical reasoning with misdirection"));

        return new AptitudeResponse(fallbackQuestions);
    }
}
