package com.syntaxarena.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Extracts and improves resume content with the Gemini API.
 * Failures are reported to the caller; no placeholder resume is ever returned.
 */
@Service
public class ResumeParserService {

    private static final Logger log = LoggerFactory.getLogger(ResumeParserService.class);

    private static final String EXTRACTION_PROMPT = """
            Extract all information from this resume document and structure it as JSON with the following fields:
            {
              "name": "full name",
              "email": "email address",
              "phone": "phone number",
              "location": "city, state/country",
              "summary": "professional summary or objective",
              "experience": [
                { "company": "company name", "title": "job title", "duration": "start - end date", "description": ["bullet point 1", "bullet point 2"] }
              ],
              "education": [
                { "school": "school name", "degree": "degree name", "year": "graduation year" }
              ],
              "skills": ["skill1", "skill2"],
              "projects": [
                { "name": "project name", "description": "project description", "technologies": ["tech1", "tech2"] }
              ]
            }

            Extract all visible information. If a field is not present, use null. Return ONLY valid JSON, no additional text or markdown formatting.""";

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final String apiKey;
    private final String endpoint;

    public ResumeParserService(
            ObjectMapper objectMapper,
            @Value("${app.gemini.api-key:}") String apiKey,
            @Value("${app.gemini.model:gemini-2.5-flash}") String model) {
        this.objectMapper = objectMapper;
        this.apiKey = apiKey;
        this.endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent";
        this.httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();
    }

    public String parseResume(MultipartFile file) throws IOException {
        String mimeType = file.getContentType() == null ? "application/pdf" : file.getContentType();
        Map<String, Object> inlineData = Map.of(
                "mime_type", mimeType,
                "data", Base64.getEncoder().encodeToString(file.getBytes()));

        List<Map<String, Object>> parts = new ArrayList<>();
        parts.add(Map.of("text", EXTRACTION_PROMPT));
        parts.add(Map.of("inline_data", inlineData));

        return requireJsonObject(generate(parts, 0.2, 0.8));
    }

    public String enhanceResumeContent(String resumeData) {
        String prompt = """
                You are a professional resume writer. Given this resume data in JSON format, enhance it by:
                1. Improving the professional summary to be more impactful
                2. Rewriting experience bullet points to be more achievement-focused
                3. Ensuring ATS-friendly keywords are included
                4. Maintaining the same JSON structure
                Never invent employers, dates, degrees or metrics that are not in the input.

                Resume data:
                """ + resumeData + """


                Return the enhanced resume in the same JSON format. Do not include markdown code fences, just return the JSON.""";

        return requireJsonObject(generate(List.of(Map.of("text", prompt)), 0.7, 0.9));
    }

    private String generate(List<Map<String, Object>> parts, double temperature, double topP) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new AiServiceException("Resume AI is not configured on the server (GEMINI_API_KEY is missing).");
        }

        Map<String, Object> body = new HashMap<>();
        body.put("contents", List.of(Map.of("parts", parts)));
        body.put("generationConfig", Map.of(
                "temperature", temperature,
                "topP", topP,
                "maxOutputTokens", 4096,
                "responseMimeType", "application/json"));

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(90))
                    .header("Content-Type", "application/json")
                    .header("x-goog-api-key", apiKey)
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body)))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                log.warn("Gemini API returned HTTP {}: {}", response.statusCode(),
                        response.body().length() > 500 ? response.body().substring(0, 500) : response.body());
                throw new AiServiceException("The resume AI service returned an error (HTTP " + response.statusCode() + ").");
            }

            JsonNode root = objectMapper.readTree(response.body());
            StringBuilder text = new StringBuilder();
            for (JsonNode part : root.path("candidates").path(0).path("content").path("parts")) {
                text.append(part.path("text").asText(""));
            }
            if (text.length() == 0) {
                throw new AiServiceException("The resume AI service returned an empty response.");
            }
            return text.toString();
        } catch (IOException e) {
            log.warn("Gemini API call failed: {}", e.getMessage());
            throw new AiServiceException("The resume AI service is unreachable right now.", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AiServiceException("The resume request was interrupted.", e);
        }
    }

    /** Returns the JSON object in the model output, normalised, or throws. */
    private String requireJsonObject(String text) {
        String json = AiChatClient.extractJson(text, '{');
        if (json == null) {
            throw new AiServiceException("The resume AI did not return structured data. Please try another file.");
        }
        try {
            return objectMapper.writeValueAsString(objectMapper.readTree(json));
        } catch (IOException e) {
            throw new AiServiceException("The resume AI returned malformed data. Please try again.", e);
        }
    }
}
