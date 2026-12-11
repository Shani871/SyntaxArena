import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Bot, Check, Copy, Loader2, Maximize2, Minimize2, Send, ThumbsDown, ThumbsUp, User as UserIcon, X } from 'lucide-react';
import { apiService, getErrorMessage } from '../services/apiService';
import { ChatMessage } from '../types';

interface BlackholeProps {
    onClose: () => void;
}

const PANEL_WIDTH = 400;
const PANEL_HEIGHT = 600;
const MARGIN = 24;

const clampPosition = (x: number, y: number) => ({
    x: Math.min(Math.max(MARGIN, x), Math.max(MARGIN, window.innerWidth - PANEL_WIDTH - MARGIN)),
    y: Math.min(Math.max(MARGIN, y), Math.max(MARGIN, window.innerHeight - PANEL_HEIGHT - MARGIN)),
});

const isDesktop = () => window.matchMedia('(min-width: 768px)').matches;

export const Blackhole: React.FC<BlackholeProps> = ({ onClose }) => {
    const [messages, setMessages] = useState<ChatMessage[]>([
        {
            role: 'model',
            text: "Hi, I'm **Blackhole**, your coding assistant. I can help with:\n\n- Debugging code\n- Explaining concepts\n- Algorithm suggestions\n- Best practices\n\nWhat are you working on?",
        },
    ]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isMinimized, setIsMinimized] = useState(false);
    const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
    const [desktop, setDesktop] = useState(isDesktop);
    const [position, setPosition] = useState(() =>
        clampPosition(window.innerWidth - PANEL_WIDTH - MARGIN, window.innerHeight - PANEL_HEIGHT - MARGIN),
    );
    const [isDragging, setIsDragging] = useState(false);
    const dragOffset = useRef({ x: 0, y: 0 });
    const chatEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, [messages, isLoading]);

    // Keep the panel on screen when the window is resized.
    useEffect(() => {
        const onResize = () => {
            setDesktop(isDesktop());
            setPosition((current) => clampPosition(current.x, current.y));
        };
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    useEffect(() => {
        if (!isDragging) return undefined;

        const onMove = (event: MouseEvent) =>
            setPosition(clampPosition(event.clientX - dragOffset.current.x, event.clientY - dragOffset.current.y));
        const onUp = () => setIsDragging(false);

        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        return () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
        };
    }, [isDragging]);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    const startDrag = (event: React.MouseEvent) => {
        if (!desktop) return;
        setIsDragging(true);
        dragOffset.current = { x: event.clientX - position.x, y: event.clientY - position.y };
    };

    const handleSendMessage = async () => {
        const text = input.trim();
        if (!text || isLoading) return;

        const history = messages;
        setMessages((prev) => [...prev, { role: 'user', text }]);
        setInput('');
        setIsLoading(true);

        try {
            const reply = await apiService.chatWithBlackhole(history, text);
            setMessages((prev) => [...prev, { role: 'model', text: reply }]);
        } catch (error) {
            setMessages((prev) => [...prev, { role: 'model', text: `**Couldn't get a response.** ${getErrorMessage(error)}` }]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleFeedback = (index: number, type: 'like' | 'dislike') => {
        setMessages((prev) =>
            prev.map((msg, i) => (i === index ? { ...msg, feedback: msg.feedback === type ? undefined : type } : msg)),
        );
    };

    const handleCopy = async (text: string, index: number) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedIndex(index);
            window.setTimeout(() => setCopiedIndex(null), 2000);
        } catch {
            // Clipboard access can be blocked by the browser; nothing else to do.
        }
    };

    const panelStyle: React.CSSProperties | undefined = desktop ? { left: position.x, top: position.y } : undefined;

    return (
        <div
            role="dialog"
            aria-label="Blackhole AI assistant"
            style={panelStyle}
            className={`fixed z-50 flex flex-col overflow-hidden border border-white/10 bg-slate-900 shadow-2xl animate-scale-in ${
                desktop ? 'rounded-2xl' : 'inset-x-2 bottom-2 rounded-2xl'
            } ${isMinimized ? 'h-14 md:w-[300px]' : desktop ? 'h-[600px] w-[400px]' : 'top-2'}`}
        >
            <div
                className={`flex h-14 shrink-0 items-center justify-between border-b border-white/10 bg-slate-900 px-4 select-none ${
                    desktop ? 'cursor-move' : ''
                }`}
                onMouseDown={startDrag}
            >
                <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-300">
                        <Bot size={16} />
                    </div>
                    <div>
                        <div className="text-sm font-semibold text-white">Blackhole AI</div>
                        <div className="text-[11px] text-slate-500">Coding assistant</div>
                    </div>
                </div>
                <div className="flex items-center gap-1" onMouseDown={(event) => event.stopPropagation()}>
                    <button
                        onClick={() => setIsMinimized((value) => !value)}
                        className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                        aria-label={isMinimized ? 'Expand assistant' : 'Minimize assistant'}
                    >
                        {isMinimized ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
                    </button>
                    <button
                        onClick={onClose}
                        className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                        aria-label="Close assistant"
                    >
                        <X size={14} />
                    </button>
                </div>
            </div>

            {!isMinimized && (
                <>
                    <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
                        {messages.map((msg, idx) => (
                            <div key={idx} className={`group flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                                <div
                                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                                        msg.role === 'user' ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-sky-300'
                                    }`}
                                >
                                    {msg.role === 'user' ? <UserIcon size={13} /> : <Bot size={13} />}
                                </div>

                                <div className={`flex max-w-[80%] flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                                    <div
                                        className={`overflow-hidden break-words rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed ${
                                            msg.role === 'user'
                                                ? 'rounded-tr-sm bg-sky-500 text-slate-950'
                                                : 'rounded-tl-sm border border-white/[0.08] bg-slate-800/60 text-slate-200'
                                        }`}
                                    >
                                        <ReactMarkdown
                                            remarkPlugins={[remarkGfm]}
                                            components={{
                                                code({ className, children, ...props }) {
                                                    const isBlock = /language-/.test(className || '') || String(children).includes('\n');
                                                    return isBlock ? (
                                                        <code
                                                            className={`my-2 block overflow-x-auto rounded-lg border border-white/10 bg-slate-950 p-3 font-mono text-xs text-slate-200 ${className ?? ''}`}
                                                            {...props}
                                                        >
                                                            {children}
                                                        </code>
                                                    ) : (
                                                        <code className="rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[11px] text-amber-300" {...props}>
                                                            {children}
                                                        </code>
                                                    );
                                                },
                                                p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                                                ul: ({ children }) => <ul className="mb-2 list-inside list-disc space-y-1">{children}</ul>,
                                                ol: ({ children }) => <ol className="mb-2 list-inside list-decimal space-y-1">{children}</ol>,
                                                a: ({ href, children }) => (
                                                    <a href={href} target="_blank" rel="noopener noreferrer" className="text-sky-300 underline-offset-2 hover:underline">
                                                        {children}
                                                    </a>
                                                ),
                                                strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
                                                blockquote: ({ children }) => (
                                                    <blockquote className="my-2 border-l-2 border-slate-600 pl-3 text-slate-400">{children}</blockquote>
                                                ),
                                            }}
                                        >
                                            {msg.text}
                                        </ReactMarkdown>
                                    </div>

                                    {msg.role === 'model' && idx > 0 && (
                                        <div className="mt-1 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                                            <button
                                                onClick={() => handleCopy(msg.text, idx)}
                                                className="rounded p-1 text-slate-500 transition-colors hover:text-slate-200"
                                                aria-label="Copy response"
                                            >
                                                {copiedIndex === idx ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                                            </button>
                                            <button
                                                onClick={() => handleFeedback(idx, 'like')}
                                                className={`rounded p-1 transition-colors ${msg.feedback === 'like' ? 'text-emerald-400' : 'text-slate-500 hover:text-emerald-400'}`}
                                                aria-label="Mark as helpful"
                                            >
                                                <ThumbsUp size={12} />
                                            </button>
                                            <button
                                                onClick={() => handleFeedback(idx, 'dislike')}
                                                className={`rounded p-1 transition-colors ${msg.feedback === 'dislike' ? 'text-rose-400' : 'text-slate-500 hover:text-rose-400'}`}
                                                aria-label="Mark as not helpful"
                                            >
                                                <ThumbsDown size={12} />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                        {isLoading && (
                            <div className="flex items-center gap-2 pl-10 text-xs text-slate-400">
                                <Loader2 size={12} className="animate-spin" />
                                Thinking…
                            </div>
                        )}
                        <div ref={chatEndRef} />
                    </div>

                    <form
                        className="shrink-0 border-t border-white/10 bg-slate-900 p-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            handleSendMessage();
                        }}
                    >
                        <div className="flex gap-2">
                            <input
                                type="text"
                                value={input}
                                onChange={(event) => setInput(event.target.value)}
                                placeholder="Ask anything about code…"
                                aria-label="Message"
                                maxLength={4000}
                                className="input"
                            />
                            <button type="submit" disabled={isLoading || !input.trim()} className="btn-primary px-3" aria-label="Send message">
                                <Send size={15} />
                            </button>
                        </div>
                        <p className="mt-2 text-center text-[11px] text-slate-500">AI can make mistakes. Verify important information.</p>
                    </form>
                </>
            )}
        </div>
    );
};
