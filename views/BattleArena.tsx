import React, { useState, useEffect, useRef } from 'react';
import { Play, Send, AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Terminal as TerminalIcon, FileText, Lightbulb, XCircle, Zap, Timer, Code2, RefreshCw, Settings, Swords, Trophy, Clock, Upload, Shield, Loader2 } from 'lucide-react';
import { Problem, BattleState, ChatMessage, GameMode, ArenaMatch } from '../types';
import { SAMPLE_PROBLEMS, MOCK_USER } from '../constants';
import { CodeEditor } from '../components/CodeEditor';
import { generateProblemVariant, getInvigilatorHint } from '../services/geminiService';
import { apiService, getErrorMessage, ValidationResult } from '../services/apiService';
import { useArenaWebSocket, ArenaMessage } from '../hooks/useArenaWebSocket';
import { useProctoring } from '../hooks/useProctoring';
import { ProctoringCamera } from '../components/ProctoringCamera';
import { ProctoringSetup } from '../components/ProctoringSetup';
import { useAuth } from '../components/AuthContext';

interface BattleArenaProps {
    mode?: GameMode;
    setMode?: (mode: GameMode) => void;
    /** Set when this battle is a real-time arena match against another player. */
    arenaMatch?: ArenaMatch | null;
}

type Language = 'java' | 'python' | 'javascript';

/** Generic starter code used for the built-in sample problems. */
const starterStub = (language: Language) => {
    switch (language) {
        case 'python':
            return 'def solve(*args):\n    # Write your solution here\n    pass\n';
        case 'javascript':
            return 'function solve(...args) {\n  // Write your solution here\n}\n';
        case 'java':
        default:
            return 'public class Solution {\n    // Write your solution here\n}\n';
    }
};

const BATTLE_SECONDS = 900;

export const BattleArena: React.FC<BattleArenaProps> = ({ mode = GameMode.BATTLE, setMode, arenaMatch = null }) => {
    const { user } = useAuth();
    const isArena = mode === GameMode.BATTLE && arenaMatch !== null;
    const isSimulatedBattle = mode === GameMode.BATTLE && !isArena;
    const myName = user?.displayName || user?.email?.split('@')[0] || 'You';
    const [matchState, setMatchState] = useState<'SEARCHING' | 'FOUND' | 'BATTLE'>(isArena ? 'BATTLE' : 'SEARCHING');
    const [problem, setProblem] = useState<Problem>(() =>
        arenaMatch
            ? {
                id: arenaMatch.sessionId,
                title: arenaMatch.problemTitle,
                baseDescription: arenaMatch.problemDescription,
                difficulty: (['Easy', 'Medium', 'Hard'].includes(arenaMatch.difficulty) ? arenaMatch.difficulty : 'Medium') as Problem['difficulty'],
                initialCode: arenaMatch.starterCode,
                examples: arenaMatch.examples,
            }
            : SAMPLE_PROBLEMS[0],
    );
    const [code, setCode] = useState(() => arenaMatch?.starterCode || starterStub('java'));
    const lastStarterRef = useRef(code);
    const [arenaStatus, setArenaStatus] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [currentXp, setCurrentXp] = useState(MOCK_USER.xp);
    const [selectedLanguage, setSelectedLanguage] = useState<Language>('java');

    // Tabs State
    const [activeLeftTab, setActiveLeftTab] = useState<'DESCRIPTION' | 'SUBMISSIONS' | 'CONFIG'>('DESCRIPTION');
    const [activeBottomTab, setActiveBottomTab] = useState<'CONSOLE' | 'TESTS'>('CONSOLE');
    const [isConsoleOpen, setIsConsoleOpen] = useState(true);
    const [testResults, setTestResults] = useState<{ id: number; input: string; expected: string; actual: string; passed: boolean }[]>([]);

    // Validation & Result Modal State
    const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
    const [showResultModal, setShowResultModal] = useState<'WIN' | 'LOSE' | 'TIMEOUT' | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Hint Menu State
    const [showHintMenu, setShowHintMenu] = useState(false);
    const [confirmModal, setConfirmModal] = useState<{ show: boolean; type: 'SYNTAX' | 'LOGIC' | 'OPTIMIZATION' | 'EXPLANATION'; cost: number } | null>(null);
    const [currentHint, setCurrentHint] = useState<{ type: string; text: string } | null>(null);

    // Practice State
    const [practiceDifficulty, setPracticeDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
    const [practiceTopic, setPracticeTopic] = useState("Algorithms");
    const [practiceStats, setPracticeStats] = useState({ solved: 0, attempts: 0 });
    const [editorTheme, setEditorTheme] = useState("app");

    // Battle State
    const [battle, setBattle] = useState<BattleState>({
        isActive: false,
        timeLeft: arenaMatch ? Math.max(0, arenaMatch.remainingSeconds) : BATTLE_SECONDS,
        myProgress: 0,
        opponentProgress: 0,
        opponentName: arenaMatch ? arenaMatch.opponent.username : 'Practice bot'
    });

    // Real-time arena connection (inactive unless this is an arena match).
    const handleArenaMessage = (message: ArenaMessage) => {
        if (message.type === 'OPPONENT_PROGRESS' && typeof message.payload?.opponentProgress === 'number') {
            setBattle(prev => ({ ...prev, opponentProgress: Math.max(0, Math.min(100, message.payload.opponentProgress)) }));
        }
        if (message.type === 'GAME_END') {
            const winnerId: string | null = message.payload?.winnerId ?? null;
            const reason: string = message.payload?.reason ?? '';
            setBattle(prev => ({ ...prev, isActive: false }));
            setArenaStatus(null);
            if (winnerId && winnerId === arenaMatch?.playerId) {
                setShowResultModal('WIN');
            } else if (!winnerId && reason === 'TIMEOUT') {
                setShowResultModal('TIMEOUT');
            } else {
                setShowResultModal('LOSE');
            }
        }
    };
    const arenaSocket = useArenaWebSocket({
        playerId: isArena ? arenaMatch!.playerId : '',
        initialSessionId: arenaMatch?.sessionId ?? null,
        onMessage: handleArenaMessage,
    });
    const { connect: connectArena } = arenaSocket;
    useEffect(() => {
        if (isArena) connectArena();
    }, [isArena, connectArena]);

    // Chat/Invigilator State
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [inputMessage, setInputMessage] = useState("");
    const chatEndRef = useRef<HTMLDivElement>(null);

    // Proctoring State
    const [showProctoringSetup, setShowProctoringSetup] = useState(mode === GameMode.BATTLE || mode === GameMode.ASSESSMENT);
    const [proctoringEnabled, setProctoringEnabled] = useState(false);

    const proctoring = useProctoring({
        onViolation: (count, reason) => {
            setMessages(prev => [...prev, {
                role: 'model',
                text: `⚠️ PROCTORING VIOLATION (${count}/4): ${reason === 'NO_FACE' ? 'No face detected' : 'Multiple faces detected'}. Please ensure only you are visible.`
            }]);
        },
        onDisqualified: () => {
            // Redirect to home instead of showing modal
            if (setMode) {
                setMode(GameMode.HOME);
            }
            setBattle(prev => ({ ...prev, isActive: false }));
        },
        maxViolations: 4,
    });

    // Initialize Practice or Matchmaking Sequence
    useEffect(() => {
        // If we are in Practice Mode, ensure we are immediately in BATTLE state
        if (mode === GameMode.PRACTICE) {
            setMatchState('BATTLE');
            loadPracticeProblem(practiceDifficulty);
            // If the user hasn't explicitly navigated tabs yet, default to CONFIG for better UX
            // We use a ref or just simple logic: if currently on SUBMISSIONS (default hidden) switch to CONFIG
            if (activeLeftTab === 'SUBMISSIONS') setActiveLeftTab('CONFIG');
        } else if (!isArena && matchState === 'BATTLE') {
            // If switching back to a simulated battle, start the intro sequence again.
            setMatchState('SEARCHING');
        }
    }, [mode]);

    // Handle Matchmaking Timers
    useEffect(() => {
        if (mode === GameMode.PRACTICE || isArena) return;

        if (matchState === 'SEARCHING') {
            const timer = setTimeout(() => setMatchState('FOUND'), 3000);
            return () => clearTimeout(timer);
        }
        if (matchState === 'FOUND') {
            const timer = setTimeout(() => {
                setMatchState('BATTLE');
                setActiveLeftTab('DESCRIPTION'); // Auto-show problem in Battle
            }, 2500);
            return () => clearTimeout(timer);
        }
    }, [matchState, mode, isArena]);

    // Load a problem for practice based on difficulty
    const loadPracticeProblem = async (difficulty: 'Easy' | 'Medium' | 'Hard') => {
        setIsLoading(true);
        setTestResults([]);
        setValidationResult(null);

        try {
            const generated = await apiService.generateQuestion(practiceTopic, difficulty, selectedLanguage);
            setProblem({
                id: `gen_${Date.now()}`,
                title: generated.title,
                baseDescription: generated.description,
                difficulty,
                topic: practiceTopic,
                initialCode: generated.starterCode,
                testHarness: generated.testHarness,
                examples: generated.examples,
            });
            const starter = generated.starterCode || starterStub(selectedLanguage);
            setCode(starter);
            lastStarterRef.current = starter;
            setMessages([{ role: 'model', text: `>> PRACTICE MODE INITIALIZED.\n>> DIFFICULTY: ${difficulty.toUpperCase()}` }]);
        } catch (error) {
            // Fall back to a built-in problem so practice still works offline.
            const fallback = SAMPLE_PROBLEMS.find(p => p.difficulty === difficulty) ?? SAMPLE_PROBLEMS[0];
            setProblem(fallback);
            const starter = starterStub(selectedLanguage);
            setCode(starter);
            lastStarterRef.current = starter;
            setMessages([{ role: 'model', text: `>> Could not generate a new problem (${getErrorMessage(error)}). Loaded a built-in problem instead.` }]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleLanguageChange = (language: Language) => {
        setSelectedLanguage(language);
        // Swap the template only if the user has not started editing it.
        if (code === lastStarterRef.current) {
            const starter = starterStub(language);
            setCode(starter);
            lastStarterRef.current = starter;
        }
    };

    // Initialize Battle when entering BATTLE state
    useEffect(() => {
        if (matchState !== 'BATTLE' || mode === GameMode.PRACTICE) return;

        if (isArena) {
            // Both arena players must see the identical problem statement.
            setBattle(prev => ({ ...prev, isActive: true }));
            setMessages([{ role: 'model', text: `Match started against ${arenaMatch!.opponent.username}. First validated solution wins.` }]);
            return;
        }

        const initBattle = async () => {
            setIsLoading(true);
            const variantDesc = await generateProblemVariant(problem);
            setProblem(prev => ({ ...prev, generatedStory: variantDesc }));
            setBattle(prev => ({ ...prev, isActive: true, opponentProgress: 0 }));
            setMessages([{ role: 'model', text: 'System Initialized. Invigilator AI active.' }]);
            setIsLoading(false);
        };
        initBattle();
    }, [matchState, problem.id, mode]);

    // Simulate Opponent & Timer
    useEffect(() => {
        if (!battle.isActive && mode !== GameMode.PRACTICE) return;

        const interval = setInterval(() => {
            setBattle(prev => {
                let newOppProgress = prev.opponentProgress;

                if (isSimulatedBattle) {
                    const oppChance = Math.random();
                    newOppProgress = prev.opponentProgress < 100 && oppChance > 0.7
                        ? prev.opponentProgress + 5
                        : prev.opponentProgress;
                }

                return {
                    ...prev,
                    timeLeft: prev.timeLeft > 0 ? prev.timeLeft - 1 : 0,
                    opponentProgress: newOppProgress
                };
            });
        }, 1000);

        return () => clearInterval(interval);
    }, [battle.isActive, mode, isSimulatedBattle]);

    // Timer expiry and opponent win check
    useEffect(() => {
        if (showResultModal) return; // Already showing a result

        // Check for timeout
        if (battle.timeLeft === 0 && !validationResult?.allPassed) {
            if (isArena) {
                // The server decides the arena result; wait briefly for GAME_END.
                arenaSocket.sendTimeout();
                setArenaStatus('Time is up. Waiting for the final result…');
                const fallback = window.setTimeout(() => {
                    setShowResultModal(current => current ?? 'TIMEOUT');
                    setBattle(prev => ({ ...prev, isActive: false }));
                }, 8000);
                return () => window.clearTimeout(fallback);
            }
            setShowResultModal('TIMEOUT');
            setBattle(prev => ({ ...prev, isActive: false }));
        }

        // Check for opponent win (simulated battle only; arena results come from the server)
        if (isSimulatedBattle && battle.opponentProgress >= 100 && !validationResult?.allPassed) {
            setShowResultModal('LOSE');
            setBattle(prev => ({ ...prev, isActive: false }));
        }
    }, [battle.timeLeft, battle.opponentProgress, validationResult, mode, showResultModal, isArena, isSimulatedBattle]);

    // Scroll chat to bottom - FIX: Use 'nearest' block to prevent whole page jump
    useEffect(() => {
        if (isConsoleOpen) {
            chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }, [messages, activeBottomTab, isConsoleOpen]);

    const handleSendMessage = async () => {
        if (!inputMessage.trim()) return;

        const userMsgText = inputMessage;
        const newUserMsg: ChatMessage = { role: 'user', text: userMsgText };

        setMessages(prev => [...prev, newUserMsg]);
        setInputMessage("");

        const currentHistory = [...messages, newUserMsg];
        const response = await getInvigilatorHint(currentHistory, problem.generatedStory || problem.baseDescription, code, 'GENERAL');
        setMessages(prev => [...prev, { role: 'model', text: response }]);
    };

    const handleBuyHint = (type: 'SYNTAX' | 'LOGIC' | 'OPTIMIZATION' | 'EXPLANATION', cost: number) => {
        if (currentXp < cost) {
            setMessages(prev => [...prev, { role: 'model', text: `[SYSTEM] Insufficient XP. Required: ${cost} XP.` }]);
            setShowHintMenu(false);
            return;
        }
        setConfirmModal({ show: true, type, cost });
        setShowHintMenu(false);
    };

    const onConfirmPurchase = async () => {
        if (!confirmModal) return;
        const { type, cost } = confirmModal;

        setConfirmModal(null);
        setCurrentXp(prev => prev - cost);

        const systemMsg: ChatMessage = { role: 'user', text: `>> PURCHASE_HINT --type=${type} --cost=${cost}` };
        const processingMsg: ChatMessage = { role: 'model', text: 'Processing transaction... Analyzing code context...' };

        setMessages(prev => [...prev, systemMsg, processingMsg]);

        const currentHistory = [...messages, systemMsg, processingMsg];
        const response = await getInvigilatorHint(currentHistory, problem.generatedStory || problem.baseDescription, code, type);
        setMessages(prev => [...prev, { role: 'model', text: response }]);

        // Store hint in sidebar
        setCurrentHint({ type: type, text: response });
        // Auto-switch to Problem tab to show hint
        setActiveLeftTab('DESCRIPTION');
    };

    const getFileName = () => {
        switch (selectedLanguage) {
            case 'python': return 'solution.py';
            case 'javascript': return 'solution.js';
            case 'java': default: return 'Solution.java';
        }
    };

    const handleSubmit = async () => {
        setIsLoading(true);
        setMessages(prev => [...prev, { role: 'user', text: ">> RUNNING CODE..." }]);

        // The harness is only meaningful for the language it was written in (Java).
        const harness = selectedLanguage === 'java' ? problem.testHarness : undefined;
        const result = await apiService.executeCode(selectedLanguage, code, harness);

        setIsLoading(false);
        setIsConsoleOpen(true);

        // Check output for "Test Passed" / "Test Failed" to update Tests tab
        if (result.output) {
            const lines = result.output.split('\n');
            const results = lines
                .filter(l => l.includes("Test Passed") || l.includes("Test Failed"))
                .map((l, idx) => ({
                    id: idx + 1,
                    input: "Hidden Test Case " + (idx + 1),
                    expected: "Pass",
                    actual: l.includes("Passed") ? "Pass" : "Fail",
                    passed: l.includes("Test Passed")
                }));

            if (results.length > 0) {
                setTestResults(results);
                setActiveBottomTab('TESTS'); // Switch to tests if we have results
                setMessages(prev => [...prev, { role: 'model', text: `>> TESTS COMPLETED: ${results.filter(r => r.passed).length}/${results.length} PASSED` }]);
            } else {
                setActiveBottomTab('CONSOLE'); // Default to console calls
                setMessages(prev => [...prev, { role: 'model', text: `>> OUTPUT:\n${result.output}` }]);
            }
        } else if (result.error) {
            setActiveBottomTab('CONSOLE');
            setMessages(prev => [...prev, { role: 'model', text: `>> ERROR:\n${result.error}` }]);
        } else {
            setActiveBottomTab('CONSOLE');
            setMessages(prev => [...prev, { role: 'model', text: '>> Program finished with no output.' }]);
        }
    };

    // Submit solution for validation
    const handleSubmitSolution = async () => {
        setIsSubmitting(true);
        setMessages(prev => [...prev, { role: 'user', text: '>> SUBMITTING SOLUTION FOR VALIDATION...' }]);
        setPracticeStats(prev => ({ ...prev, attempts: prev.attempts + 1 }));
        let result: ValidationResult;
        try {
            result = await apiService.validateSolution(code, selectedLanguage, problem.generatedStory || problem.baseDescription);
        } catch (error) {
            setIsSubmitting(false);
            setIsConsoleOpen(true);
            setActiveBottomTab('CONSOLE');
            setMessages(prev => [...prev, { role: 'model', text: `>> ERROR: ${getErrorMessage(error, 'Validation service unavailable. Please try again.')}` }]);
            return;
        }

        setIsSubmitting(false);
        setIsConsoleOpen(true);
        setActiveBottomTab('TESTS');
        setValidationResult(result);

        setTestResults(result.results.map((r, idx) => ({
            id: r.testNumber || idx + 1,
            input: r.input,
            expected: r.expected,
            actual: r.actual,
            passed: r.passed
        })));

        const progressPercent = Math.round((result.passedCount / Math.max(result.totalCount, 1)) * 100);
        setBattle(prev => ({ ...prev, myProgress: progressPercent }));

        setMessages(prev => [...prev, {
            role: 'model',
            text: `>> VALIDATION COMPLETE\n>> Tests Passed: ${result.passedCount}/${result.totalCount}\n>> ${result.feedback}`
        }]);

        if (isArena) {
            // The server decides who solved it first and replies with GAME_END.
            arenaSocket.sendProgress(progressPercent, result.passedCount, result.totalCount);
            arenaSocket.submitSolution(result.allPassed, result.passedCount, result.totalCount);
            if (result.allPassed) {
                setArenaStatus('Solution accepted. Confirming the result with the server…');
            }
            return;
        }

        if (result.allPassed) {
            setShowResultModal('WIN');
            setPracticeStats(prev => ({ ...prev, solved: prev.solved + 1 }));
            setBattle(prev => ({ ...prev, isActive: false }));
            const xpReward = problem.difficulty === 'Hard' ? 150 : problem.difficulty === 'Medium' ? 100 : 50;
            setCurrentXp(prev => prev + xpReward);
        }
    };

    const toggleConsole = () => {
        setIsConsoleOpen(!isConsoleOpen);
    };

    const selectConsoleTab = (tab: 'CONSOLE' | 'TESTS') => {
        setActiveBottomTab(tab);
        if (!isConsoleOpen) setIsConsoleOpen(true);
    };

    // -----------------------------------------------------------
    // RENDER: MATCHMAKING OVERLAY (Skipped in Practice)
    // -----------------------------------------------------------
    if (matchState === 'SEARCHING') {
        return (
            <div className="h-full w-full flex flex-col items-center justify-center bg-cyber-dark text-white relative overflow-hidden">
                <div className="absolute inset-0 bg-slate-900 opacity-50"></div>
                <div className="relative z-10 flex flex-col items-center">
                    <div className="relative w-80 h-80 mb-10 flex items-center justify-center">
                        <div className="absolute inset-0 border border-slate-800 rounded-full opacity-50"></div>
                        <div className="absolute inset-0 rounded-full border-t-2 border-cyber-blue animate-[spin_3s_linear_infinite]"></div>
                        <div className="w-3 h-3 bg-white rounded-full animate-pulse"></div>
                    </div>
                    <div className="text-center space-y-2">
                        <h2 className="text-xl font-semibold text-white font-sans">Preparing your battle…</h2>
                        <p className="text-sm text-slate-400 font-sans">You'll face a simulated practice opponent. For live matches, use the Arena.</p>
                    </div>
                </div>
            </div>
        );
    }

    // -----------------------------------------------------------
    // RENDER: MATCH FOUND
    // -----------------------------------------------------------
    if (matchState === 'FOUND') {
        return (
            <div className="h-full w-full flex flex-col items-center justify-center bg-slate-950 text-white relative overflow-hidden">
                
                <div className="flex flex-col md:flex-row items-center gap-12 md:gap-32 animate-fade-in relative z-10">
                    <div className="flex flex-col items-center gap-6 animate-slide-in-left">
                        <div className="relative">
                            <div className="w-40 h-40 rounded-full border-4 border-cyber-blue bg-slate-900 flex items-center justify-center z-10 relative overflow-hidden">
                                <span className="text-5xl font-bold text-white z-10">{myName.slice(0, 2).toUpperCase()}</span>
                            </div>
                        </div>
                        <div className="text-center">
                            <h3 className="text-2xl font-bold text-white tracking-wide">{myName}</h3>
                            <p className="text-cyber-blue font-bold text-sm tracking-wider uppercase">You</p>
                        </div>
                    </div>
                    <div className="flex flex-col items-center justify-center">
                        <span className="text-8xl font-bold italic text-transparent bg-clip-text bg-gradient-to-br from-red-500 via-orange-500 to-yellow-500">VS</span>
                    </div>
                    <div className="flex flex-col items-center gap-6 animate-slide-in-right">
                        <div className="relative">
                            <div className="w-40 h-40 rounded-full border-4 border-cyber-danger bg-slate-900 flex items-center justify-center z-10 relative overflow-hidden">
                                <span className="text-5xl font-bold text-white z-10">AI</span>
                            </div>
                        </div>
                        <div className="text-center">
                            <h3 className="text-2xl font-bold text-white tracking-wide">{battle.opponentName}</h3>
                            <p className="text-cyber-danger font-bold text-sm tracking-wider uppercase">Simulated opponent</p>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // -----------------------------------------------------------
    // RENDER: BATTLE ARENA
    // -----------------------------------------------------------
    return (
        <div className="h-full w-full flex flex-col bg-slate-950 overflow-hidden relative animate-fade-in font-sans">

            {/* Top Bar */}
            <div className="bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2 md:px-4 md:min-h-14 shrink-0 z-20">
                <div className="flex items-center gap-3 min-w-0 basis-full sm:basis-auto sm:flex-1">
                    <div className={`w-1.5 h-8 shrink-0 rounded-full ${mode === GameMode.PRACTICE ? 'bg-cyber-neon' : 'bg-green-500'}`}></div>
                    <div className="min-w-0">
                        <h1 className="font-semibold text-white text-sm md:text-base leading-tight truncate">{problem.title}</h1>
                        <span className={`block truncate text-[10px] font-semibold uppercase tracking-wider ${mode === GameMode.PRACTICE ? 'text-cyber-neon' : 'text-green-400'}`}>
                            {mode === GameMode.PRACTICE ? 'Practice Mode' : isArena ? `Arena · vs ${battle.opponentName}` : problem.difficulty}
                        </span>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <div className="flex items-center bg-slate-900 rounded border border-slate-800 px-2 py-1">
                        <select
                            value={selectedLanguage}
                            onChange={(e) => handleLanguageChange(e.target.value as Language)}
                            aria-label="Programming language"
                            className="bg-transparent text-xs font-bold text-gray-300 outline-none cursor-pointer"
                        >
                            <option value="java">Java</option>
                            <option value="python">Python</option>
                            <option value="javascript">JavaScript</option>
                        </select>
                    </div>

                    <div className={`flex items-center gap-2 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 ${battle.timeLeft < 60 && mode !== GameMode.PRACTICE ? 'border-red-900/50' : ''}`}>
                        <Timer size={14} className={battle.timeLeft < 60 && mode !== GameMode.PRACTICE ? 'text-red-500 animate-pulse' : 'text-slate-400'} />
                        <span className="font-mono text-base md:text-lg font-bold text-white tabular-nums">
                            {Math.floor(battle.timeLeft / 60).toString().padStart(2, '0')}:{String(battle.timeLeft % 60).padStart(2, '0')}
                        </span>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <div className="hidden md:flex items-center gap-2 bg-slate-900 px-2 py-1.5 rounded border border-slate-800">
                        <Zap size={12} className="text-yellow-500 fill-yellow-500" />
                        <span className="font-mono text-xs text-white font-bold">{currentXp}</span>
                    </div>

                    {/* Hint Menu */}
                    <div className="relative">
                        <button
                            onClick={() => setShowHintMenu(!showHintMenu)}
                            aria-label="Hints"
                            className="flex items-center gap-2 px-3 py-1.5 rounded text-xs font-bold bg-slate-800/50 hover:bg-slate-800 text-slate-400 border border-slate-800"
                        >
                            <Lightbulb size={14} /> <span className="hidden sm:inline">Hint</span>
                        </button>
                        {showHintMenu && (
                            <>
                                <div className="fixed inset-0 z-40" onClick={() => setShowHintMenu(false)}></div>
                                <div className="absolute top-full right-0 mt-2 w-64 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl z-50 p-1">
                                    {[
                                        { id: 'EXPLANATION', label: 'Explain', cost: 30, color: 'text-blue-400' },
                                        { id: 'SYNTAX', label: 'Syntax', cost: 50, color: 'text-cyber-blue' },
                                        { id: 'LOGIC', label: 'Logic', cost: 100, color: 'text-cyber-neon' },
                                        { id: 'OPTIMIZATION', label: 'Optimize', cost: 150, color: 'text-cyber-purple' }
                                    ].map((item) => (
                                        <button
                                            key={item.id}
                                            onClick={() => handleBuyHint(item.id as any, item.cost)}
                                            className="flex items-center justify-between w-full p-2 hover:bg-slate-800/50 rounded text-left group"
                                        >
                                            <span className={`text-xs font-bold text-white`}>{item.label}</span>
                                            <span className="text-xs font-mono text-red-400 font-bold">-{item.cost}</span>
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>

                    <button
                        onClick={handleSubmit}
                        disabled={isLoading}
                        aria-label="Run code"
                        className="flex items-center gap-2 px-4 py-1.5 bg-green-700 hover:bg-green-600 text-white rounded text-xs font-bold transition-colors disabled:opacity-50"
                    >
                        <Play size={14} fill="currentColor" /> <span>Run</span>
                    </button>

                    <button
                        onClick={handleSubmitSolution}
                        disabled={isSubmitting}
                        aria-label="Submit solution"
                        className="flex items-center gap-2 px-4 py-1.5 bg-cyber-purple hover:bg-purple-600 text-white rounded text-xs font-bold transition-colors disabled:opacity-50"
                    >
                        {isSubmitting ? (
                            <><div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" /> <span className="hidden sm:inline">Validating...</span></>
                        ) : (
                            <><Upload size={14} /> <span>Submit</span></>
                        )}
                    </button>
                </div>
            </div>

            {/* Main Workspace - Stable Flex Layout */}
            <div className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0 relative">

                {/* Left Panel: Problem & Config */}
                <div className="w-full lg:w-[35%] h-[40%] lg:h-full flex flex-col border-b lg:border-b-0 lg:border-r border-slate-800 bg-slate-900 overflow-hidden shrink-0">
                    <div className="flex border-b border-slate-800 bg-slate-900 shrink-0">
                        <button
                            onClick={() => setActiveLeftTab('DESCRIPTION')}
                            className={`flex-1 py-3 text-xs font-bold flex items-center justify-center gap-2 relative ${activeLeftTab === 'DESCRIPTION' ? 'text-white bg-slate-800/50' : 'text-slate-500 hover:bg-slate-900'}`}
                        >
                            <FileText size={14} /> Problem
                            {activeLeftTab === 'DESCRIPTION' && <div className="absolute top-0 left-0 w-full h-0.5 bg-cyber-blue"></div>}
                        </button>

                        <button
                            onClick={() => setActiveLeftTab('CONFIG')}
                            className={`flex-1 py-3 text-xs font-bold flex items-center justify-center gap-2 relative ${activeLeftTab === 'CONFIG' ? 'text-white bg-slate-800/50' : 'text-slate-500 hover:bg-slate-900'}`}
                        >
                            {mode === GameMode.PRACTICE ? <Settings size={14} /> : <Swords size={14} />}
                            {mode === GameMode.PRACTICE ? 'Practice' : 'Status'}
                            {activeLeftTab === 'CONFIG' && <div className={`absolute top-0 left-0 w-full h-0.5 ${mode === GameMode.PRACTICE ? 'bg-cyber-neon' : 'bg-cyber-danger'}`}></div>}
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-6">
                        {activeLeftTab === 'DESCRIPTION' && (
                            <div className="prose prose-invert prose-sm max-w-none">
                                {isLoading ? (
                                    <div className="space-y-4 animate-pulse mt-4">
                                        <div className="h-6 bg-slate-800/50 rounded w-3/4"></div>
                                        <div className="h-4 bg-slate-800/50 rounded w-full"></div>
                                    </div>
                                ) : (
                                    <>
                                        <div className="mb-6">
                                            <h3 className="text-white font-bold mb-2">Problem Description</h3>
                                            <p className="text-gray-300 text-sm leading-relaxed">{problem.generatedStory || problem.baseDescription}</p>
                                        </div>

                                        {problem.examples && problem.examples.length > 0 && (
                                            <>
                                                <h4 className="text-white font-bold text-xs uppercase tracking-wider mb-2">Examples</h4>
                                                <div className="bg-slate-950 p-3 rounded border border-slate-800 font-mono text-xs mb-4 space-y-2 text-slate-300">
                                                    {problem.examples.map((example, index) => (
                                                        <div key={index} className="whitespace-pre-wrap break-words">{example}</div>
                                                    ))}
                                                </div>
                                            </>
                                        )}

                                        {arenaStatus && (
                                            <div className="mb-4 flex items-center gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                                                <Loader2 size={14} className="animate-spin" /> {arenaStatus}
                                            </div>
                                        )}

                                        {/* AI Hint Section */}
                                        {currentHint && (
                                            <div className="mt-6 bg-gradient-to-br from-purple-900/20 to-blue-900/20 border border-purple-500/30 rounded-lg p-4 animate-slide-up">
                                                <div className="flex items-center gap-2 mb-3">
                                                    <Lightbulb size={16} className="text-purple-400 fill-purple-400" />
                                                    <h4 className="text-purple-300 font-bold text-sm uppercase tracking-wider">AI Hint ({currentHint.type})</h4>
                                                    <button
                                                        onClick={() => setCurrentHint(null)}
                                                        className="ml-auto text-gray-500 hover:text-white transition-colors"
                                                    >
                                                        <XCircle size={14} />
                                                    </button>
                                                </div>
                                                <div className="text-gray-300 text-sm leading-relaxed whitespace-pre-wrap">
                                                    {currentHint.text}
                                                </div>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        )}

                        {activeLeftTab === 'CONFIG' && mode === GameMode.PRACTICE && (
                            <div className="space-y-6">
                                <div className="bg-slate-900 p-4 rounded border border-slate-800">
                                    <div className="text-xs text-slate-400 mb-3 font-bold uppercase">Topic</div>
                                    <input
                                        type="text"
                                        value={practiceTopic}
                                        onChange={(e) => setPracticeTopic(e.target.value)}
                                        className="w-full bg-slate-800/50 border border-slate-800 rounded px-3 py-2 text-xs text-white focus:border-cyber-neon outline-none mb-4"
                                        placeholder="e.g. Arrays, Recursion..."
                                    />

                                    <div className="text-xs text-slate-400 mb-3 font-bold uppercase">Difficulty</div>
                                    <div className="flex gap-2 mb-4">
                                        {(['Easy', 'Medium', 'Hard'] as const).map(diff => (
                                            <button
                                                key={diff}
                                                onClick={() => { setPracticeDifficulty(diff); loadPracticeProblem(diff); }}
                                                className={`flex-1 py-2 text-xs font-bold rounded transition-all border ${practiceDifficulty === diff
                                                    ? 'bg-cyber-neon/10 text-cyber-neon border-cyber-neon'
                                                    : 'bg-slate-800/50 text-slate-500 border-transparent hover:bg-slate-800'
                                                    }`}
                                            >
                                                {diff}
                                            </button>
                                        ))}
                                    </div>
                                    <button
                                        onClick={() => loadPracticeProblem(practiceDifficulty)}
                                        className="w-full py-2 bg-slate-800/50 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-bold rounded flex items-center justify-center gap-2"
                                    >
                                        <RefreshCw size={12} /> Reload Problem
                                    </button>
                                </div>

                                <div className="bg-slate-900 p-4 rounded border border-slate-800">
                                    <div className="text-xs text-slate-400 mb-3 font-bold uppercase">Editor Theme</div>
                                    <div className="flex gap-2">
                                        {[['app', 'Default'], ['vs-dark', 'Classic'], ['light', 'Light']].map(([t, label]) => (
                                            <button
                                                key={t}
                                                onClick={() => setEditorTheme(t)}
                                                className={`flex-1 py-2 text-xs font-bold rounded capitalize border ${editorTheme === t ? 'bg-cyber-blue/10 text-cyber-blue border-cyber-blue' : 'bg-slate-800/50 text-slate-500 border-transparent'}`}
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="bg-slate-900 border border-slate-800 p-3 rounded text-center">
                                        <div className="text-2xl font-bold text-white">{practiceStats.solved}</div>
                                        <div className="text-[9px] text-slate-500 uppercase font-bold mt-1">Solved</div>
                                    </div>
                                    <div className="bg-slate-900 border border-slate-800 p-3 rounded text-center">
                                        <div className="text-2xl font-bold text-white">{practiceStats.attempts}</div>
                                        <div className="text-[9px] text-slate-500 uppercase font-bold mt-1">Attempts</div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeLeftTab === 'CONFIG' && mode === GameMode.BATTLE && (
                            <div className="space-y-6">
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <div className="flex justify-between text-xs items-center">
                                            <span className="font-bold text-cyber-blue">YOU</span>
                                            <span className="font-mono text-white">{battle.myProgress}%</span>
                                        </div>
                                        <div className="h-1.5 bg-slate-950 w-full rounded-full border border-slate-800">
                                            <div className="h-full bg-cyber-blue transition-all duration-700" style={{ width: `${battle.myProgress}%` }}></div>
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <div className="flex justify-between text-xs items-center">
                                            <span className="font-bold text-cyber-danger">OPPONENT</span>
                                            <span className="font-mono text-white">{battle.opponentProgress}%</span>
                                        </div>
                                        <div className="h-1.5 bg-slate-950 w-full rounded-full border border-slate-800">
                                            <div className="h-full bg-cyber-danger transition-all duration-700" style={{ width: `${battle.opponentProgress}%` }}></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Panel: Editor & Console */}
                <div className="flex-1 flex flex-col min-w-0 bg-slate-900 h-[60%] lg:h-full relative overflow-hidden">

                    {/* Editor - Flexible Height */}
                    <div className="flex-1 flex flex-col min-h-0 border-b border-slate-800 relative">
                        <CodeEditor
                            code={code}
                            setCode={setCode}
                            preventPaste={true}
                            language={selectedLanguage}
                            theme={editorTheme}
                            filename={getFileName()}
                        />
                    </div>

                    {/* Bottom Panel - Fixed Height when open */}
                    <div
                        className={`flex flex-col border-t border-slate-800 bg-slate-950 transition-all duration-300 ease-in-out shrink-0 ${isConsoleOpen ? 'h-[40%] md:h-64' : 'h-10'}`}
                    >
                        <div
                            className="flex border-b border-slate-800 bg-slate-900 justify-between items-center pr-2 h-10 shrink-0 cursor-pointer hover:bg-slate-800/50"
                            onClick={toggleConsole}
                        >
                            <div className="flex h-full">
                                <button
                                    onClick={(e) => { e.stopPropagation(); selectConsoleTab('CONSOLE'); }}
                                    className={`px-5 h-full text-xs font-bold flex items-center gap-2 relative ${activeBottomTab === 'CONSOLE' && isConsoleOpen ? 'text-white bg-slate-950' : 'text-slate-500'}`}
                                >
                                    <TerminalIcon size={12} /> Console
                                    {activeBottomTab === 'CONSOLE' && isConsoleOpen && <div className="absolute top-0 left-0 w-full h-0.5 bg-green-500"></div>}
                                </button>
                                <button
                                    onClick={(e) => { e.stopPropagation(); selectConsoleTab('TESTS'); }}
                                    className={`px-5 h-full text-xs font-bold flex items-center gap-2 relative ${activeBottomTab === 'TESTS' && isConsoleOpen ? 'text-white bg-slate-950' : 'text-slate-500'}`}
                                >
                                    <CheckCircle2 size={12} /> Tests
                                    {activeBottomTab === 'TESTS' && isConsoleOpen && <div className="absolute top-0 left-0 w-full h-0.5 bg-green-500"></div>}
                                </button>
                            </div>
                            {isConsoleOpen ? <ChevronDown size={14} className="text-slate-500" /> : <ChevronUp size={14} className="text-slate-500" />}
                        </div>

                        <div className="flex-1 flex flex-col overflow-hidden">
                            {activeBottomTab === 'CONSOLE' ? (
                                <>
                                    <div className="flex-1 overflow-y-auto p-4 space-y-1 font-mono text-xs text-slate-300">
                                        {messages.map((msg, i) => (
                                            <div key={i} className={`flex gap-3 ${msg.role === 'model' ? 'text-green-400' : 'text-blue-400'}`}>
                                                <span className="font-bold select-none">{msg.role === 'user' ? '>>' : '$'}</span>
                                                <span>{msg.text}</span>
                                            </div>
                                        ))}
                                        <div ref={chatEndRef} />
                                    </div>
                                    <div className="p-2 bg-slate-900 flex gap-2 border-t border-slate-800 items-center shrink-0">
                                        <span className="text-green-500 font-mono py-1 pl-2">{'>'}</span>
                                        <input
                                            type="text"
                                            value={inputMessage}
                                            onChange={(e) => setInputMessage(e.target.value)}
                                            onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                                            className="flex-1 bg-transparent text-gray-300 text-xs font-mono focus:outline-none"
                                            placeholder="Type command..."
                                        />
                                        <button onClick={handleSendMessage} className="p-1.5 hover:text-white text-slate-400"><Send size={12} /></button>
                                    </div>
                                </>
                            ) : (
                                <div className="flex-1 overflow-y-auto p-4 font-mono text-xs">
                                    {testResults.length === 0 ? (
                                        <div className="h-full flex flex-col items-center justify-center text-slate-500 space-y-2">
                                            <Code2 size={32} className="opacity-20" />
                                            <span>Run code to see results</span>
                                        </div>
                                    ) : (
                                        <div className="space-y-2">
                                            {testResults.map((result) => (
                                                <div key={result.id} className={`p-2 rounded border ${result.passed ? 'bg-green-900/10 border-green-900/30' : 'bg-red-900/10 border-red-900/30'}`}>
                                                    <div className="flex items-center gap-2 mb-1">
                                                        {result.passed ? <CheckCircle2 size={12} className="text-green-500" /> : <XCircle size={12} className="text-red-500" />}
                                                        <span className={`font-bold ${result.passed ? 'text-green-400' : 'text-red-400'}`}>Test {result.id}</span>
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-300">
                                                        <div>Exp: {result.expected}</div>
                                                        <div>Act: {result.actual}</div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

            </div>

            {/* Confirmation Modal */}
            {confirmModal && confirmModal.show && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm">
                    <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl shadow-2xl max-w-sm w-full">
                        <h3 className="text-lg font-bold text-white mb-2 flex items-center gap-2">
                            <AlertTriangle className="text-yellow-500" size={20} /> Confirm Purchase
                        </h3>
                        <p className="text-sm text-slate-400 mb-6">Spend {confirmModal.cost} XP for a {confirmModal.type} hint?</p>
                        <div className="flex justify-end gap-3">
                            <button
                                onClick={() => setConfirmModal(null)}
                                className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white rounded"
                            >
                                CANCEL
                            </button>
                            <button
                                onClick={onConfirmPurchase}
                                className="px-4 py-2 bg-cyber-blue text-white text-xs font-bold rounded"
                            >
                                CONFIRM
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Result Modal (Win/Lose/Timeout) */}
            {showResultModal && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md">
                    <div className={`relative p-8 rounded-2xl shadow-2xl max-w-md w-full text-center animate-fade-in ${showResultModal === 'WIN'
                        ? 'bg-gradient-to-br from-slate-900 to-emerald-950 border border-green-500/30'
                        : showResultModal === 'TIMEOUT'
                            ? 'bg-gradient-to-br from-slate-900 to-amber-950 border border-yellow-500/30'
                            : 'bg-gradient-to-br from-slate-900 to-rose-950 border border-red-500/30'
                        }`}>
                        {/* Glow effect */}
                        <div className={`absolute inset-0 rounded-2xl opacity-20 blur-xl ${showResultModal === 'WIN' ? 'bg-green-500' : showResultModal === 'TIMEOUT' ? 'bg-yellow-500' : 'bg-red-500'
                            }`}></div>

                        <div className="relative z-10">
                            {/* Icon */}
                            <div className={`w-24 h-24 mx-auto mb-6 rounded-full flex items-center justify-center ${showResultModal === 'WIN'
                                ? 'bg-green-500/20'
                                : showResultModal === 'TIMEOUT'
                                    ? 'bg-yellow-500/20'
                                    : 'bg-red-500/20'
                                }`}>
                                {showResultModal === 'WIN' && <Trophy size={48} className="text-green-400" />}
                                {showResultModal === 'TIMEOUT' && <Clock size={48} className="text-yellow-400" />}
                                {showResultModal === 'LOSE' && <XCircle size={48} className="text-red-400" />}
                            </div>

                            {/* Title */}
                            <h2 className={`text-3xl font-bold mb-2 ${showResultModal === 'WIN' ? 'text-green-400' : showResultModal === 'TIMEOUT' ? 'text-yellow-400' : 'text-red-400'
                                }`}>
                                {showResultModal === 'WIN' && 'VICTORY!'}
                                {showResultModal === 'TIMEOUT' && "TIME'S UP!"}
                                {showResultModal === 'LOSE' && 'DEFEATED'}
                            </h2>

                            {/* Subtitle */}
                            <p className="text-gray-400 mb-6">
                                {showResultModal === 'WIN' && 'All test cases passed! Great work!'}
                                {showResultModal === 'TIMEOUT' && 'The clock ran out before you could solve it.'}
                                {showResultModal === 'LOSE' && (isArena ? 'Your opponent finished ahead of you.' : 'Your opponent solved it first.')}
                            </p>

                            {/* Stats */}
                            <div className="grid grid-cols-3 gap-4 mb-6">
                                <div className="bg-slate-900 rounded-lg p-3">
                                    <div className="text-2xl font-bold text-white">
                                        {validationResult ? `${validationResult.passedCount}/${validationResult.totalCount}` : '0/0'}
                                    </div>
                                    <div className="text-[10px] text-gray-500 uppercase">Tests Passed</div>
                                </div>
                                <div className="bg-slate-900 rounded-lg p-3">
                                    <div className="text-2xl font-bold text-white">
                                        {Math.floor((BATTLE_SECONDS - battle.timeLeft) / 60)}:{String((BATTLE_SECONDS - battle.timeLeft) % 60).padStart(2, '0')}
                                    </div>
                                    <div className="text-[10px] text-gray-500 uppercase">Time Used</div>
                                </div>
                                <div className="bg-slate-900 rounded-lg p-3">
                                    <div className={`text-2xl font-bold ${showResultModal === 'WIN' ? 'text-green-400' : 'text-gray-400'}`}>
                                        {showResultModal === 'WIN' ? `+${problem.difficulty === 'Hard' ? 150 : problem.difficulty === 'Medium' ? 100 : 50}` : '+0'}
                                    </div>
                                    <div className="text-[10px] text-gray-500 uppercase">XP Earned</div>
                                </div>
                            </div>

                            {/* Actions */}
                            <div className="flex gap-3 justify-center">
                                {isArena ? (
                                    <button
                                        onClick={() => setMode?.(GameMode.ARENA)}
                                        className="px-6 py-2.5 bg-slate-800/50 hover:bg-slate-800 text-white text-sm font-bold rounded-lg transition-colors"
                                    >
                                        Back to Arena
                                    </button>
                                ) : (
                                <button
                                    onClick={() => {
                                        setShowResultModal(null);
                                        setValidationResult(null);
                                        setTestResults([]);
                                        setBattle(prev => ({ ...prev, isActive: true, timeLeft: BATTLE_SECONDS, myProgress: 0, opponentProgress: 0 }));
                                    }}
                                    className="px-6 py-2.5 bg-slate-800/50 hover:bg-slate-800 text-white text-sm font-bold rounded-lg transition-colors"
                                >
                                    Try Again
                                </button>
                                )}
                                {mode === GameMode.PRACTICE && (
                                    <button
                                        onClick={() => {
                                            setShowResultModal(null);
                                            loadPracticeProblem(practiceDifficulty);
                                        }}
                                        className="px-6 py-2.5 bg-cyber-purple hover:bg-purple-600 text-white text-sm font-bold rounded-lg transition-colors"
                                    >
                                        Next Problem
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Proctoring Setup Modal - MANDATORY for Battle/Arena */}
            {showProctoringSetup && (mode === GameMode.BATTLE || mode === GameMode.ASSESSMENT) && (
                <ProctoringSetup
                    onReady={() => {
                        setShowProctoringSetup(false);
                        setProctoringEnabled(true);
                    }}
                    onCancel={() => {
                        // Proctoring is mandatory for battles; leave instead.
                        setMode?.(isArena ? GameMode.ARENA : GameMode.HOME);
                    }}
                    onVideoRef={proctoring.attachVideoStream}
                    startProctoring={proctoring.startProctoring}
                    hasPermission={proctoring.hasPermission}
                    faceCount={proctoring.faceCount}
                    status={proctoring.status}
                    errorMessage={proctoring.errorMessage}
                />
            )}

            {/* Block battle UI if proctoring not enabled for Battle/Arena modes */}
            {(mode === GameMode.BATTLE || mode === GameMode.ASSESSMENT) && !proctoringEnabled && (
                <div className="fixed inset-0 z-50 bg-black flex items-center justify-center">
                    <div className="text-center">
                        <Shield size={64} className="text-gray-600 mx-auto mb-4" />
                        <p className="text-gray-400 text-lg">Waiting for proctoring setup...</p>
                    </div>
                </div>
            )}

            {/* Proctoring Camera (when active) */}
            {proctoringEnabled && proctoring.isEnabled && !showProctoringSetup && (
                <ProctoringCamera
                    faceCount={proctoring.faceCount}
                    violations={proctoring.violations}
                    maxViolations={proctoring.maxViolations}
                    status={proctoring.status}
                    onVideoRef={proctoring.attachVideoStream}
                />
            )}

            {/* Disqualified Modal */}
            {(showResultModal as string) === 'DISQUALIFIED' && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md">
                    <div className="relative p-8 rounded-2xl shadow-2xl max-w-md w-full text-center bg-gradient-to-br from-slate-900 to-rose-950 border border-red-500/30">
                        <div className="absolute inset-0 rounded-2xl opacity-20 blur-xl bg-red-500"></div>

                        <div className="relative z-10">
                            <div className="w-24 h-24 mx-auto mb-6 rounded-full flex items-center justify-center bg-red-500/20">
                                <Shield size={48} className="text-red-400" />
                            </div>

                            <h2 className="text-3xl font-bold mb-2 text-red-400">DISQUALIFIED</h2>

                            <p className="text-gray-400 mb-6">
                                You have been disqualified due to multiple proctoring violations.
                            </p>

                            <div className="bg-slate-900 rounded-lg p-4 mb-6 text-left">
                                <p className="text-sm text-gray-400">
                                    <span className="text-red-400 font-bold">Violations:</span> {proctoring.violations}/{proctoring.maxViolations}
                                </p>
                                <p className="text-sm text-gray-500 mt-2">
                                    • This battle will not count<br />
                                    • No XP will be awarded<br />
                                    • Rating unaffected
                                </p>
                            </div>

                            <button
                                onClick={() => {
                                    setShowResultModal(null);
                                    proctoring.stopProctoring();
                                    setProctoringEnabled(false);
                                }}
                                className="px-8 py-3 bg-slate-800/50 hover:bg-slate-800 text-white text-sm font-bold rounded-xl transition-colors"
                            >
                                Return to Home
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};