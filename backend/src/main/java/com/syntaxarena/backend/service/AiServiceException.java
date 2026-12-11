package com.syntaxarena.backend.service;

/**
 * Raised when an upstream AI provider cannot produce a usable answer.
 * The message is safe to show to end users.
 */
public class AiServiceException extends RuntimeException {

    public AiServiceException(String message) {
        super(message);
    }

    public AiServiceException(String message, Throwable cause) {
        super(message, cause);
    }
}
