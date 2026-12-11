package com.syntaxarena.backend.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class AiChatClientTest {

    @Test
    void extractsObjectFromMarkdownFence() {
        String text = "Here you go:\n```json\n{\"title\": \"Two Sum\", \"tags\": [\"array\"]}\n```";
        assertThat(AiChatClient.extractJson(text, '{')).isEqualTo("{\"title\": \"Two Sum\", \"tags\": [\"array\"]}");
    }

    @Test
    void extractsArray() {
        assertThat(AiChatClient.extractJson("noise [1, 2, 3] trailing", '[')).isEqualTo("[1, 2, 3]");
    }

    @Test
    void returnsNullWhenNoJsonPresent() {
        assertThat(AiChatClient.extractJson("no json here", '{')).isNull();
        assertThat(AiChatClient.extractJson(null, '{')).isNull();
    }
}
