import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Clock, Loader2, Swords, Target, Users, X } from 'lucide-react';
import { ArenaMessage, useArenaWebSocket } from '../hooks/useArenaWebSocket';
import { useAuth } from '../components/AuthContext';
import { ArenaMatch } from '../types';

interface ArenaLobbyProps {
    onMatchFound: (match: ArenaMatch) => void;
}

interface SessionPayload {
    sessionId: string;
    problemTitle: string;
    problemDescription: string;
    difficulty: string;
    starterCode?: string;
    examples?: string[];
    remainingSeconds?: number;
    durationSeconds?: number;
    players: Array<{ playerId: string; username: string; rating: number }>;
}

const DEFAULT_RATING = 1200;

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const Avatar: React.FC<{ name: string; tone: 'self' | 'opponent' }> = ({ name, tone }) => (
    <div
        className={`flex h-24 w-24 items-center justify-center rounded-full border-2 text-3xl font-semibold text-white md:h-28 md:w-28 ${
            tone === 'self' ? 'border-sky-400 bg-sky-500/10' : 'border-rose-400 bg-rose-500/10'
        }`}
    >
        {name.slice(0, 2).toUpperCase()}
    </div>
);

export const ArenaLobby: React.FC<ArenaLobbyProps> = ({ onMatchFound }) => {
    const { user } = useAuth();
    const playerId = user?.uid ?? '';
    const username = user?.displayName || user?.email?.split('@')[0] || 'Player';

    const [lobbyState, setLobbyState] = useState<'IDLE' | 'CONNECTING' | 'SEARCHING' | 'FOUND'>('IDLE');
    const [match, setMatch] = useState<ArenaMatch | null>(null);
    const [searchTime, setSearchTime] = useState(0);
    const [queuePosition, setQueuePosition] = useState<number | null>(null);
    const handoffTimer = useRef<number | undefined>(undefined);

    const handleMessage = useCallback(
        (message: ArenaMessage) => {
            switch (message.type) {
                case 'JOIN_QUEUE':
                    setLobbyState((current) => (current === 'FOUND' ? current : 'SEARCHING'));
                    if (typeof message.payload?.queuePosition === 'number') {
                        setQueuePosition(message.payload.queuePosition);
                    }
                    break;

                case 'MATCH_FOUND': {
                    const session = message.payload as SessionPayload;
                    const opponent = session.players.find((p) => p.playerId !== playerId);
                    if (!opponent) return;

                    const found: ArenaMatch = {
                        sessionId: session.sessionId,
                        playerId,
                        problemTitle: session.problemTitle,
                        problemDescription: session.problemDescription,
                        difficulty: session.difficulty,
                        starterCode: session.starterCode,
                        examples: session.examples ?? [],
                        remainingSeconds: session.remainingSeconds ?? session.durationSeconds ?? 900,
                        opponent: { playerId: opponent.playerId, username: opponent.username, rating: opponent.rating },
                    };
                    setMatch(found);
                    setLobbyState('FOUND');
                    // Show the match screen briefly, then enter the battle.
                    handoffTimer.current = window.setTimeout(() => onMatchFound(found), 2500);
                    break;
                }

                case 'LEAVE_QUEUE':
                    setLobbyState('IDLE');
                    setSearchTime(0);
                    setQueuePosition(null);
                    break;
            }
        },
        [playerId, onMatchFound],
    );

    const { connected, error, connect, joinQueue, leaveQueue } = useArenaWebSocket({ playerId, onMessage: handleMessage });

    useEffect(() => () => window.clearTimeout(handoffTimer.current), []);

    // Join the queue as soon as the connection is ready.
    useEffect(() => {
        if (lobbyState === 'CONNECTING' && connected) {
            joinQueue(username, DEFAULT_RATING);
            setLobbyState('SEARCHING');
        }
    }, [connected, joinQueue, lobbyState, username]);

    useEffect(() => {
        if (lobbyState !== 'SEARCHING') return undefined;
        const interval = window.setInterval(() => setSearchTime((prev) => prev + 1), 1000);
        return () => window.clearInterval(interval);
    }, [lobbyState]);

    const handleJoinQueue = () => {
        setSearchTime(0);
        setQueuePosition(null);
        if (connected) {
            joinQueue(username, DEFAULT_RATING);
            setLobbyState('SEARCHING');
        } else {
            setLobbyState('CONNECTING');
            connect();
        }
    };

    const handleCancelSearch = () => {
        leaveQueue();
        setLobbyState('IDLE');
        setSearchTime(0);
        setQueuePosition(null);
    };

    if (lobbyState === 'FOUND' && match) {
        return (
            <div className="flex h-full w-full flex-col items-center justify-center px-6 animate-fade-in">
                <p className="eyebrow">Match found</p>
                <div className="mt-8 flex flex-col items-center gap-8 md:flex-row md:gap-20">
                    <div className="flex flex-col items-center gap-3">
                        <Avatar name={username} tone="self" />
                        <p className="text-lg font-semibold text-white">{username}</p>
                        <p className="text-xs font-medium text-sky-300">You</p>
                    </div>
                    <span className="text-2xl font-semibold text-slate-500">vs</span>
                    <div className="flex flex-col items-center gap-3">
                        <Avatar name={match.opponent.username} tone="opponent" />
                        <p className="text-lg font-semibold text-white">{match.opponent.username}</p>
                        <p className="text-xs font-medium text-rose-300">Opponent</p>
                    </div>
                </div>
                <div className="mt-10 text-center">
                    <p className="text-sm text-slate-400">Challenge</p>
                    <h2 className="mt-1 text-xl font-semibold text-white">{match.problemTitle}</h2>
                    <p className="mt-4 flex items-center justify-center gap-2 text-sm text-slate-400">
                        <Loader2 size={14} className="animate-spin" /> Starting battle…
                    </p>
                </div>
            </div>
        );
    }

    if (lobbyState === 'SEARCHING' || lobbyState === 'CONNECTING') {
        return (
            <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center animate-fade-in">
                <div className="relative flex h-40 w-40 items-center justify-center">
                    <div className="absolute inset-0 rounded-full border border-slate-800" />
                    <div className="absolute inset-6 rounded-full border border-slate-800" />
                    <div className="absolute inset-0 animate-[spin_2.5s_linear_infinite] rounded-full border-t-2 border-sky-400" />
                    <Swords size={28} className="text-sky-300" />
                </div>
                <h2 className="mt-8 text-2xl font-semibold text-white">
                    {lobbyState === 'CONNECTING' ? 'Connecting to the arena…' : 'Searching for an opponent…'}
                </h2>
                <div className="mt-3 flex items-center justify-center gap-6 text-sm text-slate-400">
                    <span className="flex items-center gap-2">
                        <Clock size={15} /> {formatTime(searchTime)}
                    </span>
                    {queuePosition !== null && (
                        <span className="flex items-center gap-2">
                            <Users size={15} /> {queuePosition} in queue
                        </span>
                    )}
                </div>
                {error && (
                    <p className="mt-4 flex items-center gap-2 text-sm text-rose-300">
                        <AlertCircle size={15} /> {error}
                    </p>
                )}
                <button onClick={handleCancelSearch} className="btn-secondary mt-8">
                    <X size={16} /> Cancel
                </button>
            </div>
        );
    }

    return (
        <div className="page">
            <div className="page-container max-w-4xl">
                <header>
                    <p className="eyebrow">Arena</p>
                    <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">Real-time 1v1 battles</h1>
                    <p className="mt-2 text-slate-400">Get matched with another developer and race to solve the same problem.</p>
                </header>

                <section className="card p-6 md:p-8">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/10 text-sky-300">
                            <Swords size={20} />
                        </div>
                        <h2 className="text-xl font-semibold text-white">Quick match</h2>
                    </div>
                    <p className="mt-3 max-w-lg text-sm leading-6 text-slate-400">
                        You'll be paired with the next available player. The first correct, validated solution wins.
                    </p>

                    <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-400">
                        <li className="flex items-center gap-2">
                            <Clock size={15} /> 15 minute time limit
                        </li>
                        <li className="flex items-center gap-2">
                            <Users size={15} /> Live opponent progress
                        </li>
                        <li className="flex items-center gap-2">
                            <Target size={15} /> Proctored session
                        </li>
                    </ul>

                    {error && lobbyState === 'IDLE' && (
                        <p className="mt-6 flex items-center gap-2 text-sm text-rose-300">
                            <AlertCircle size={15} /> {error}
                        </p>
                    )}

                    <button onClick={handleJoinQueue} disabled={!playerId} className="btn-primary mt-8 px-6">
                        <Swords size={17} /> Find match
                    </button>
                </section>
            </div>
        </div>
    );
};
