export interface User {
  id: string;
  username: string;
  logicRating: number;
  codingRating: number;
  streak: number;
  xp: number;
  level?: number;
  rank?: string;
  conceptsLearned: string[];
  tutorialsCompleted: string[];
}

export interface TodoItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface Problem {
  id: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  baseDescription: string;
  generatedStory?: string;
  topic?: string;
  initialCode?: string;
  testHarness?: string;
  examples?: string[];
}

/** A real-time arena match handed from the lobby to the battle screen. */
export interface ArenaMatch {
  sessionId: string;
  playerId: string;
  problemTitle: string;
  problemDescription: string;
  difficulty: string;
  starterCode?: string;
  examples: string[];
  remainingSeconds: number;
  opponent: { playerId: string; username: string; rating: number };
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  feedback?: 'like' | 'dislike';
}

export interface BattleState {
  isActive: boolean;
  timeLeft: number;
  myProgress: number; // 0-100
  opponentProgress: number; // 0-100
  opponentName: string;
}

export enum GameMode {
  AUTH = 'AUTH',
  ASSESSMENT = 'ASSESSMENT',
  BATTLE = 'BATTLE',
  PRACTICE = 'PRACTICE',
  ARENA = 'ARENA',
  VISUALIZER = 'VISUALIZER',
  DASHBOARD = 'DASHBOARD',
  LEADERBOARD = 'LEADERBOARD',
  PLAYGROUND = 'PLAYGROUND',
  TUTORIALS = 'TUTORIALS',
  DOCS = 'DOCS',
  HOME = 'HOME',
  PROFILE = 'PROFILE',
  APTITUDE = 'APTITUDE',
  JOBS = 'JOBS',
  SETTINGS = 'SETTINGS',
  RESUME_BUILDER = 'RESUME_BUILDER'
}

export interface VisualizerStep {
  step: number;
  description: string;
  line?: number | null;
  changedVariables: Record<string, string>;
}

export interface ScheduledBattle {
  id: string;
  date: string;
  time: string;
  opponent: string;
}
