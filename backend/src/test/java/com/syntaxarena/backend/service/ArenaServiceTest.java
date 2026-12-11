package com.syntaxarena.backend.service;

import com.syntaxarena.backend.model.ArenaPlayer;
import com.syntaxarena.backend.model.ArenaSession;
import com.syntaxarena.backend.model.QuestionRequest;
import com.syntaxarena.backend.model.QuestionResponse;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ArenaServiceTest {

    private ArenaService newService() {
        QuestionService questions = mock(QuestionService.class);
        when(questions.generateQuestion(any(QuestionRequest.class))).thenReturn(
                new QuestionResponse("Title", "Description", List.of("ex"), "class Solution {}", ""));
        return new ArenaService(questions);
    }

    @Test
    void doesNotMatchASinglePlayerWithThemselves() {
        ArenaService service = newService();
        service.joinQueue(new ArenaPlayer("p1", "Ada", 1200));
        service.joinQueue(new ArenaPlayer("p1", "Ada", 1200));
        assertThat(service.attemptMatch()).isNull();
        assertThat(service.getQueueSize()).isEqualTo(1);
    }

    @Test
    void matchesTwoPlayersAndOnlyFirstSolverWins() {
        ArenaService service = newService();
        service.joinQueue(new ArenaPlayer("p1", "Ada", 1200));
        service.joinQueue(new ArenaPlayer("p2", "Linus", 1300));

        ArenaSession session = service.attemptMatch();
        assertThat(session).isNotNull();
        assertThat(session.getStarterCode()).isEqualTo("class Solution {}");
        assertThat(session.hasPlayer("p1")).isTrue();
        assertThat(service.getQueueSize()).isZero();

        assertThat(service.submitSolution(session.getSessionId(), "p2", true, 5, 5)).isTrue();
        assertThat(service.submitSolution(session.getSessionId(), "p1", true, 5, 5)).isFalse();
        assertThat(session.getWinnerId()).isEqualTo("p2");
    }
}
