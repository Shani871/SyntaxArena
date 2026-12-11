package com.syntaxarena.backend.service;

/** Maps chat roles coming from the frontend onto the roles the AI API accepts. */
final class ChatRoles {

    private ChatRoles() {
    }

    static String normalize(String role) {
        if (role == null) {
            return "user";
        }
        return switch (role.toLowerCase()) {
            case "model", "assistant" -> "assistant";
            default -> "user";
        };
    }
}
