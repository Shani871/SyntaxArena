package com.syntaxarena.backend.model;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class AptitudeRequest {
    @NotBlank(message = "topic is required")
    @Size(max = 100)
    private String topic;
    @Min(1)
    @Max(10)
    private int numberOfQuestions = 3;
    @Size(max = 20)
    private String difficulty = "medium"; // easy, medium, hard
    @Size(max = 30)
    private String category = "mixed"; // logic, numerical, analytical, mixed

    public AptitudeRequest() {
    }

    public AptitudeRequest(String topic, int numberOfQuestions) {
        this.topic = topic;
        this.numberOfQuestions = numberOfQuestions;
    }

    public AptitudeRequest(String topic, int numberOfQuestions, String difficulty, String category) {
        this.topic = topic;
        this.numberOfQuestions = numberOfQuestions;
        this.difficulty = difficulty;
        this.category = category;
    }

    public String getTopic() {
        return topic;
    }

    public void setTopic(String topic) {
        this.topic = topic;
    }

    public int getNumberOfQuestions() {
        return numberOfQuestions;
    }

    public void setNumberOfQuestions(int numberOfQuestions) {
        this.numberOfQuestions = numberOfQuestions;
    }

    public String getDifficulty() {
        return difficulty;
    }

    public void setDifficulty(String difficulty) {
        this.difficulty = difficulty;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }
}
