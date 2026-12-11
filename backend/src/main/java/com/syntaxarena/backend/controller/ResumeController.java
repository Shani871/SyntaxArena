package com.syntaxarena.backend.controller;

import com.syntaxarena.backend.service.ResumeParserService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/resume")
public class ResumeController {

    private static final Set<String> SUPPORTED_TYPES = Set.of(
            "application/pdf", "image/png", "image/jpeg", "image/jpg", "image/webp");
    private static final int MAX_RESUME_JSON_CHARS = 60_000;

    private final ResumeParserService resumeParserService;

    public ResumeController(ResumeParserService resumeParserService) {
        this.resumeParserService = resumeParserService;
    }

    @PostMapping("/parse")
    public ResponseEntity<Map<String, Object>> parseResume(@RequestParam("file") MultipartFile file) throws IOException {
        if (file.isEmpty()) {
            return badRequest("File is empty");
        }
        String contentType = file.getContentType();
        if (contentType == null || !SUPPORTED_TYPES.contains(contentType.toLowerCase())) {
            return badRequest("Only PDF, PNG, JPG and WebP files are supported");
        }

        return success(resumeParserService.parseResume(file), "Resume parsed successfully");
    }

    @PostMapping("/enhance")
    public ResponseEntity<Map<String, Object>> enhanceResume(@RequestBody Map<String, String> request) {
        String resumeData = request.get("resumeData");
        if (resumeData == null || resumeData.isBlank()) {
            return badRequest("Resume data is required");
        }
        if (resumeData.length() > MAX_RESUME_JSON_CHARS) {
            return badRequest("Resume data is too large");
        }

        return success(resumeParserService.enhanceResumeContent(resumeData), "Resume enhanced successfully");
    }

    private static ResponseEntity<Map<String, Object>> success(String data, String message) {
        Map<String, Object> body = new HashMap<>();
        body.put("success", true);
        body.put("data", data);
        body.put("message", message);
        return ResponseEntity.ok(body);
    }

    private static ResponseEntity<Map<String, Object>> badRequest(String error) {
        Map<String, Object> body = new HashMap<>();
        body.put("success", false);
        body.put("error", error);
        return ResponseEntity.badRequest().body(body);
    }
}
