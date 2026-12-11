import { useCallback, useEffect, useRef, useState } from 'react';
import { Client, IMessage } from '@stomp/stompjs';
import SockJS from 'sockjs-client/dist/sockjs';

export interface ArenaMessage {
    type: 'JOIN_QUEUE' | 'LEAVE_QUEUE' | 'MATCH_FOUND' | 'BATTLE_START' | 'PROGRESS_UPDATE' | 'OPPONENT_PROGRESS' | 'SUBMIT_SOLUTION' | 'GAME_END' | 'ERROR';
    sessionId: string | null;
    playerId: string | null;
    payload: any;
}

export interface UseArenaWebSocketOptions {
    playerId: string;
    onMessage?: (message: ArenaMessage) => void;
    /** Session to report progress for when the hook is used inside an ongoing match. */
    initialSessionId?: string | null;
}

/**
 * STOMP-over-SockJS connection to the arena backend. All server messages for
 * this player arrive on `/topic/player/{playerId}`.
 */
export const useArenaWebSocket = ({ playerId, onMessage, initialSessionId = null }: UseArenaWebSocketOptions) => {
    const [connected, setConnected] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const clientRef = useRef<Client | null>(null);
    const sessionIdRef = useRef<string | null>(initialSessionId);
    // True while this player waits in the matchmaking queue.
    const queuedRef = useRef(false);
    // Keep the latest callback without forcing a reconnect when it changes.
    const onMessageRef = useRef(onMessage);
    onMessageRef.current = onMessage;

    const connect = useCallback(() => {
        if (clientRef.current?.active || !playerId) {
            return;
        }

        const client = new Client({
            webSocketFactory: () => new SockJS('/ws/arena'),
            reconnectDelay: 5000,
            heartbeatIncoming: 10000,
            heartbeatOutgoing: 10000,
        });

        client.onConnect = () => {
            setConnected(true);
            setError(null);

            client.subscribe(`/topic/player/${playerId}`, (message: IMessage) => {
                try {
                    const parsed: ArenaMessage = JSON.parse(message.body);
                    if (parsed.type === 'MATCH_FOUND' && parsed.sessionId) {
                        sessionIdRef.current = parsed.sessionId;
                        queuedRef.current = false;
                    }
                    onMessageRef.current?.(parsed);
                } catch (parseError) {
                    console.error('Failed to parse arena message', parseError);
                }
            });
        };

        client.onStompError = () => {
            setError('Lost connection to the arena server.');
            setConnected(false);
        };

        client.onWebSocketClose = () => {
            setConnected(false);
        };

        client.onWebSocketError = () => {
            setError('Unable to reach the arena server.');
        };

        client.activate();
        clientRef.current = client;
    }, [playerId]);

    const disconnect = useCallback(() => {
        if (clientRef.current) {
            // Never leave a ghost entry in the queue when the page is closed or changed.
            if (queuedRef.current && clientRef.current.connected) {
                clientRef.current.publish({ destination: '/app/arena/leave', body: JSON.stringify({ playerId }) });
            }
            queuedRef.current = false;
            clientRef.current.deactivate();
            clientRef.current = null;
            setConnected(false);
        }
    }, [playerId]);

    const publish = useCallback((destination: string, body: Record<string, unknown>) => {
        if (!clientRef.current?.connected) {
            return false;
        }
        clientRef.current.publish({ destination, body: JSON.stringify(body) });
        return true;
    }, []);

    const joinQueue = useCallback(
        (username: string, rating: number) => {
            const sent = publish('/app/arena/join', { playerId, username, rating });
            queuedRef.current = sent;
            return sent;
        },
        [playerId, publish],
    );

    const leaveQueue = useCallback(() => {
        queuedRef.current = false;
        return publish('/app/arena/leave', { playerId });
    }, [playerId, publish]);

    const sendProgress = useCallback(
        (progress: number, testsPassed: number, totalTests: number) => {
            if (!sessionIdRef.current) return false;
            return publish('/app/arena/progress', {
                sessionId: sessionIdRef.current,
                playerId,
                progress,
                testsPassed,
                totalTests,
            });
        },
        [playerId, publish],
    );

    const submitSolution = useCallback(
        (allPassed: boolean, testsPassed: number, totalTests: number) => {
            if (!sessionIdRef.current) return false;
            return publish('/app/arena/submit', {
                sessionId: sessionIdRef.current,
                playerId,
                allPassed,
                testsPassed,
                totalTests,
            });
        },
        [playerId, publish],
    );

    const sendTimeout = useCallback(() => {
        if (!sessionIdRef.current) return false;
        return publish('/app/arena/timeout', { sessionId: sessionIdRef.current });
    }, [publish]);

    const getSessionId = useCallback(() => sessionIdRef.current, []);

    useEffect(() => disconnect, [disconnect]);

    return {
        connected,
        error,
        connect,
        disconnect,
        joinQueue,
        leaveQueue,
        sendProgress,
        submitSolution,
        sendTimeout,
        getSessionId,
    };
};
