package com.syntaxarena.backend.service;

import com.syntaxarena.backend.model.ArenaPlayer;
import com.syntaxarena.backend.model.ArenaSession;
import com.syntaxarena.backend.model.ArenaSession.SessionStatus;
import com.syntaxarena.backend.model.QuestionRequest;
import com.syntaxarena.backend.model.QuestionResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory matchmaking and battle state for the real-time arena.
 */
@Service
public class ArenaService {

    private static final Logger log = LoggerFactory.getLogger(ArenaService.class);
    /** Finished or abandoned sessions are dropped after this long. */
    private static final long SESSION_RETENTION_MS = 60 * 60 * 1000L;

    private final Deque<ArenaPlayer> matchmakingQueue = new ArrayDeque<>();
    private final Map<String, ArenaSession> activeSessions = new ConcurrentHashMap<>();
    private final Map<String, String> playerSessionMap = new ConcurrentHashMap<>();
    private final QuestionService questionService;

    public ArenaService(QuestionService questionService) {
        this.questionService = questionService;
    }

    /** Adds a player to the queue (re-joining moves them to the back). */
    public synchronized int joinQueue(ArenaPlayer player) {
        matchmakingQueue.removeIf(p -> p.getPlayerId().equals(player.getPlayerId()));
        matchmakingQueue.addLast(player);
        log.info("Player {} joined queue (size {})", player.getUsername(), matchmakingQueue.size());
        return matchmakingQueue.size();
    }

    public synchronized void leaveQueue(String playerId) {
        matchmakingQueue.removeIf(p -> p.getPlayerId().equals(playerId));
    }

    /**
     * Pairs the first two queued players. The problem is generated outside the
     * queue lock so a slow AI call never blocks other players joining.
     *
     * @return the new session, or {@code null} when fewer than two players wait
     */
    public ArenaSession attemptMatch() {
        purgeStaleSessions();

        ArenaPlayer player1;
        ArenaPlayer player2;
        synchronized (this) {
            if (matchmakingQueue.size() < 2) {
                return null;
            }
            player1 = matchmakingQueue.pollFirst();
            player2 = matchmakingQueue.pollFirst();
        }

        QuestionRequest questionRequest = new QuestionRequest();
        questionRequest.setTopic("Arrays");
        questionRequest.setDifficulty("Medium");
        questionRequest.setLanguage("java");
        QuestionResponse problem = questionService.generateQuestion(questionRequest);

        String sessionId = UUID.randomUUID().toString();
        ArenaSession session = new ArenaSession(sessionId, "gen_" + System.currentTimeMillis(),
                problem.getTitle(), problem.getDescription(), "Medium");
        session.setStarterCode(problem.getStarterCode());
        session.setExamples(problem.getExamples());
        session.addPlayer(player1);
        session.addPlayer(player2);
        session.setStatus(SessionStatus.ACTIVE);
        session.setStartTime(System.currentTimeMillis());

        activeSessions.put(sessionId, session);
        playerSessionMap.put(player1.getPlayerId(), sessionId);
        playerSessionMap.put(player2.getPlayerId(), sessionId);

        log.info("Match found: session {} ({} vs {})", sessionId, player1.getUsername(), player2.getUsername());
        return session;
    }

    public ArenaSession getSession(String sessionId) {
        return sessionId == null ? null : activeSessions.get(sessionId);
    }

    public ArenaSession getSessionByPlayer(String playerId) {
        String sessionId = playerSessionMap.get(playerId);
        return sessionId != null ? activeSessions.get(sessionId) : null;
    }

    public void updateProgress(String sessionId, String playerId, int progress, int testsPassed, int totalTests) {
        ArenaSession session = activeSessions.get(sessionId);
        if (session == null || session.getStatus() != SessionStatus.ACTIVE) {
            return;
        }
        synchronized (session) {
            for (ArenaPlayer player : session.getPlayers()) {
                if (player.getPlayerId().equals(playerId)) {
                    player.setProgress(clamp(progress));
                    player.setTestsPassed(Math.max(0, testsPassed));
                    player.setTotalTests(Math.max(0, totalTests));
                    break;
                }
            }
        }
    }

    /**
     * Records a submission.
     *
     * @return true when this submission won the session
     */
    public boolean submitSolution(String sessionId, String playerId, boolean allPassed, int testsPassed,
            int totalTests) {
        ArenaSession session = activeSessions.get(sessionId);
        if (session == null) {
            return false;
        }
        // Lock the session so two simultaneous winning submissions cannot both win.
        synchronized (session) {
            if (session.getStatus() != SessionStatus.ACTIVE) {
                return false;
            }
            for (ArenaPlayer player : session.getPlayers()) {
                if (player.getPlayerId().equals(playerId)) {
                    player.setSubmitted(true);
                    player.setSubmitTime(System.currentTimeMillis());
                    player.setTestsPassed(Math.max(0, testsPassed));
                    player.setTotalTests(Math.max(0, totalTests));
                    player.setProgress(allPassed ? 100 : clamp(testsPassed * 100 / Math.max(totalTests, 1)));

                    if (allPassed) {
                        session.setWinnerId(playerId);
                        session.setStatus(SessionStatus.COMPLETED);
                        return true;
                    }
                    break;
                }
            }
        }
        return false;
    }

    /**
     * Ends a session; returns false if it was already finished.
     */
    public boolean endSession(String sessionId, String winnerId) {
        ArenaSession session = activeSessions.get(sessionId);
        if (session == null) {
            return false;
        }
        synchronized (session) {
            if (session.getStatus() == SessionStatus.COMPLETED) {
                return false;
            }
            session.setStatus(SessionStatus.COMPLETED);
            session.setWinnerId(winnerId);
            return true;
        }
    }

    public void cleanupSession(String sessionId) {
        ArenaSession session = activeSessions.remove(sessionId);
        if (session != null) {
            for (ArenaPlayer player : session.getPlayers()) {
                playerSessionMap.remove(player.getPlayerId(), sessionId);
            }
        }
    }

    public synchronized int getQueueSize() {
        return matchmakingQueue.size();
    }

    public synchronized boolean isInQueue(String playerId) {
        return matchmakingQueue.stream().anyMatch(p -> p.getPlayerId().equals(playerId));
    }

    private void purgeStaleSessions() {
        long cutoff = System.currentTimeMillis() - SESSION_RETENTION_MS;
        activeSessions.values().stream()
                .filter(session -> session.getStartTime() < cutoff)
                .map(ArenaSession::getSessionId)
                .toList()
                .forEach(this::cleanupSession);
    }

    private static int clamp(int progress) {
        return Math.max(0, Math.min(100, progress));
    }
}
