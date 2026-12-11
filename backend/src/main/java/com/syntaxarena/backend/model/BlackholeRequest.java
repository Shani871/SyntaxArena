package com.syntaxarena.backend.model;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

public class BlackholeRequest {
    @NotBlank(message = "message is required")
    @Size(max = 4000)
    private String message;
    @Size(max = 40)
    private List<ChatHistoryItem> history;

    public BlackholeRequest() {
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }

    public List<ChatHistoryItem> getHistory() {
        return history;
    }

    public void setHistory(List<ChatHistoryItem> history) {
        this.history = history;
    }

    public static class ChatHistoryItem {
        private String role;
        private String text;

        public ChatHistoryItem() {
        }

        public String getRole() {
            return role;
        }

        public void setRole(String role) {
            this.role = role;
        }

        public String getText() {
            return text;
        }

        public void setText(String text) {
            this.text = text;
        }
    }
}
