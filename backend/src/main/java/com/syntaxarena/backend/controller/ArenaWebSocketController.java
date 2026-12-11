package com.syntaxarena.backend.controller;

import com.syntaxarena.backend.model.ArenaMessage;
import com.syntaxarena.backend.model.ArenaMessage.MessageType;
import com.syntaxarena.backend.model.ArenaPlayer;
import com.syntaxarena.backend.model.ArenaSession;
import com.syntaxarena.backend.service.ArenaService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.util.HashMap;
import java.util.Map;

@Controller
public class ArenaWebSocketController {

    private static final Logger log = LoggerFactory.getLogger(ArenaWebSocketController.class);
    /** Clients may report a timeout slightly early because of clock drift. */
    private static final int TIMEOUT_GRACE_SECONDS = 5;

    private final ArenaService arenaService;
    private final SimpMessagingTemplate messagingTemplate;

    public ArenaWebSocketController(ArenaService arenaService, SimpMessagingTemplate messagingTemplate) {
        this.arenaService = arenaService;
        this.messagingTemplate = messagingTemplate;
    }

    @MessageMapping("/arena/join")
    public void joinQueue(@Payload ArenaPlayer player) {
        if (player == null || isBlank(player.getPlayerId())) {
            return;
        }
        if (isBlank(player.getUsername())) {
            player.setUsername("Player");
        }

        int queueSize = arenaService.joinQueue(player);
        sendToPlayer(player.getPlayerId(), new ArenaMessage(MessageType.JOIN_QUEUE, null, player.getPlayerId(),
                Map.of("queuePosition", queueSize, "status", "SEARCHING")));

        ArenaSession session = arenaService.attemptMatch();
        if (session != null) {
            ArenaMessage matchMessage = new ArenaMessage(MessageType.MATCH_FOUND, session.getSessionId(), null, session);
            for (ArenaPlayer p : session.getPlayers()) {
                sendToPlayer(p.getPlayerId(), matchMessage);
            }
        }
    }

    @MessageMapping("/arena/leave")
    public void leaveQueue(@Payload Map<String, Object> payload) {
        String playerId = string(payload, "playerId");
        if (isBlank(playerId)) {
            return;
        }
        arenaService.leaveQueue(playerId);
        sendToPlayer(playerId, new ArenaMessage(MessageType.LEAVE_QUEUE, null, playerId, Map.of("status", "LEFT_QUEUE")));
    }

    @MessageMapping("/arena/progress")
    public void updateProgress(@Payload Map<String, Object> payload) {
        String sessionId = string(payload, "sessionId");
        String playerId = string(payload, "playerId");
        ArenaSession session = arenaService.getSession(sessionId);
        if (session == null || !session.hasPlayer(playerId)) {
            return;
        }

        int progress = integer(payload, "progress");
        int testsPassed = integer(payload, "testsPassed");
        int totalTests = integer(payload, "totalTests");
        arenaService.updateProgress(sessionId, playerId, progress, testsPassed, totalTests);

        ArenaPlayer opponent = session.getOpponent(playerId);
        if (opponent != null) {
            Map<String, Object> data = new HashMap<>();
            data.put("opponentProgress", progress);
            data.put("opponentTestsPassed", testsPassed);
            data.put("opponentTotalTests", totalTests);
            sendToPlayer(opponent.getPlayerId(), new ArenaMessage(MessageType.OPPONENT_PROGRESS, sessionId, playerId, data));
        }
    }

    @MessageMapping("/arena/submit")
    public void submitSolution(@Payload Map<String, Object> payload) {
        String sessionId = string(payload, "sessionId");
        String playerId = string(payload, "playerId");
        ArenaSession session = arenaService.getSession(sessionId);
        if (session == null || !session.hasPlayer(playerId)) {
            return;
        }

        boolean allPassed = Boolean.TRUE.equals(payload.get("allPassed"));
        int testsPassed = integer(payload, "testsPassed");
        int totalTests = integer(payload, "totalTests");

        if (arenaService.submitSolution(sessionId, playerId, allPassed, testsPassed, totalTests)) {
            endGame(session, playerId, "SOLVED");
            return;
        }

        ArenaPlayer opponent = session.getOpponent(playerId);
        if (opponent != null) {
            Map<String, Object> data = new HashMap<>();
            data.put("opponentSubmitted", true);
            data.put("opponentProgress", totalTests > 0 ? testsPassed * 100 / totalTests : 0);
            data.put("opponentTestsPassed", testsPassed);
            data.put("opponentTotalTests", totalTests);
            sendToPlayer(opponent.getPlayerId(), new ArenaMessage(MessageType.OPPONENT_PROGRESS, sessionId, playerId, data));
        }
    }

    @MessageMapping("/arena/timeout")
    public void handleTimeout(@Payload Map<String, Object> payload) {
        ArenaSession session = arenaService.getSession(string(payload, "sessionId"));
        if (session == null) {
            return;
        }
        // Ignore premature timeout claims; only the server clock decides.
        if (session.getRemainingSeconds() > TIMEOUT_GRACE_SECONDS) {
            return;
        }

        ArenaPlayer leader = null;
        boolean tie = false;
        for (ArenaPlayer player : session.getPlayers()) {
            if (leader == null || player.getProgress() > leader.getProgress()) {
                leader = player;
                tie = false;
            } else if (player.getProgress() == leader.getProgress()) {
                tie = true;
            }
        }
        String winnerId = leader == null || tie ? null : leader.getPlayerId();

        if (arenaService.endSession(session.getSessionId(), winnerId)) {
            endGame(session, winnerId, "TIMEOUT");
        }
    }

    private void endGame(ArenaSession session, String winnerId, String reason) {
        Map<String, Object> data = new HashMap<>();
        data.put("winnerId", winnerId);
        data.put("reason", reason);
        ArenaMessage endMessage = new ArenaMessage(MessageType.GAME_END, session.getSessionId(), winnerId, data);

        for (ArenaPlayer player : session.getPlayers()) {
            sendToPlayer(player.getPlayerId(), endMessage);
        }
        arenaService.cleanupSession(session.getSessionId());
        log.info("Session {} ended ({}), winner: {}", session.getSessionId(), reason, winnerId);
    }

    private void sendToPlayer(String playerId, ArenaMessage message) {
        messagingTemplate.convertAndSend("/topic/player/" + playerId, message);
    }

    private static String string(Map<String, Object> payload, String key) {
        Object value = payload == null ? null : payload.get(key);
        return value == null ? null : value.toString();
    }

    private static int integer(Map<String, Object> payload, String key) {
        Object value = payload == null ? null : payload.get(key);
        if (value instanceof Number number) {
            return number.intValue();
        }
        if (value instanceof String text) {
            try {
                return Integer.parseInt(text.trim());
            } catch (NumberFormatException ignored) {
                return 0;
            }
        }
        return 0;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
