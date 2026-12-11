import { auth } from './firebase';

export interface ExecutionResult {
    output: string;
    error: string;
}

export interface QuestionResult {
    title: string;
    description: string;
    examples: string[];
    starterCode: string;
    testHarness?: string;
}

export interface AptitudeQuestion {
    id: number;
    text: string;
    options: string[];
    correctAnswer: number;
    explanation?: string;
    difficulty?: string;
    skillTested?: string;
}

export interface AptitudeResult {
    questions: AptitudeQuestion[];
}

export interface ValidationResult {
    allPassed: boolean;
    passedCount: number;
    totalCount: number;
    results: {
        testNumber: number;
        input: string;
        expected: string;
        actual: string;
        passed: boolean;
    }[];
    feedback: string;
}

export interface ExecutionStep {
    step: number;
    line: number;
    description: string;
    variables: Record<string, string>;
}

export interface DocChatResult {
    response: string;
    action?: 'CREATE_DOC' | null;
    title?: string;
    category?: string;
    content?: string;
}

export interface ChatHistoryItem {
    role: string;
    text: string;
}

/** Error thrown for any failed API call; `message` is safe to show to users. */
export class ApiError extends Error {
    constructor(message: string, public readonly status: number) {
        super(message);
        this.name = 'ApiError';
    }
}

const API_BASE_URL = '/api';

const friendlyStatusMessage = (status: number): string => {
    if (status === 401) return 'Your session has expired. Please sign in again.';
    if (status === 403) return 'You do not have access to this feature.';
    if (status === 413) return 'The file is too large.';
    if (status === 429) return 'Too many requests. Please wait a moment and try again.';
    if (status >= 500) return 'The server is unavailable right now. Please try again shortly.';
    return 'The request could not be completed.';
};

/**
 * Performs an authenticated request against the backend. The current user's
 * Firebase ID token is attached automatically when someone is signed in.
 */
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }

    const token = await auth?.currentUser?.getIdToken().catch(() => undefined);
    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    let response: Response;
    try {
        response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
    } catch {
        throw new ApiError('Unable to reach the server. Check your connection and try again.', 0);
    }

    const isJson = response.headers.get('content-type')?.includes('application/json');
    const body = isJson ? await response.json().catch(() => null) : null;

    if (!response.ok) {
        const message = body && typeof body.error === 'string' ? body.error : friendlyStatusMessage(response.status);
        throw new ApiError(message, response.status);
    }

    return body as T;
}

const post = <T>(path: string, payload: unknown) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(payload) });

export const getErrorMessage = (error: unknown, fallback = 'Something went wrong. Please try again.') =>
    error instanceof Error && error.message ? error.message : fallback;

const parseResumePayload = (data: unknown): unknown => {
    if (typeof data !== 'string') return data;
    try {
        return JSON.parse(data);
    } catch {
        throw new ApiError('The resume service returned an unreadable response. Please try again.', 502);
    }
};

export const apiService = {
    /** Runs code on the server. Execution problems are reported in `error`, never thrown. */
    executeCode: async (language: string, code: string, testHarness?: string): Promise<ExecutionResult> => {
        try {
            const result = await post<ExecutionResult>('/execute', { language, code, testHarness });
            return { output: result.output ?? '', error: result.error ?? '' };
        } catch (error) {
            return { output: '', error: getErrorMessage(error) };
        }
    },

    generateQuestion: (topic: string, difficulty: string, language: string) =>
        post<QuestionResult>('/generate-question', { topic, difficulty, language }),

    generateAptitudeQuestions: (topic: string, numberOfQuestions = 3) =>
        post<AptitudeResult>('/generate-aptitude', { topic, numberOfQuestions }),

    generateCodeStory: async (code: string, language: string) =>
        (await post<{ story: string }>('/generate-code-story', { code, language })).story,

    visualizeExecution: async (code: string, language: string) =>
        (await post<{ steps: ExecutionStep[] | null }>('/visualize-execution', { code, language })).steps ?? [],

    simplifyConcept: async (concept: string, language: string, level: string) =>
        (await post<{ explanation: string }>('/simplify-concept', { concept, language, level })).explanation,

    validateSolution: (code: string, language: string, problemDescription: string) =>
        post<ValidationResult>('/validate-solution', { code, language, problemDescription }),

    chatWithBlackhole: async (history: ChatHistoryItem[], message: string) =>
        (await post<{ response: string }>('/blackhole', { message, history })).response,

    chatWithDocument: (history: ChatHistoryItem[], documentContent: string, message: string) =>
        post<DocChatResult>('/doc-chat', { documentContent, message, history }),

    parseResume: async (file: File): Promise<unknown> => {
        const formData = new FormData();
        formData.append('file', file);
        const result = await request<{ data: unknown }>('/resume/parse', { method: 'POST', body: formData });
        return parseResumePayload(result.data);
    },

    enhanceResume: async (resumeData: unknown): Promise<unknown> => {
        const result = await post<{ data: unknown }>('/resume/enhance', { resumeData: JSON.stringify(resumeData) });
        return parseResumePayload(result.data);
    },
};
