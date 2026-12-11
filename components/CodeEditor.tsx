import React, { useEffect, useRef, useState } from 'react';
import Editor, { BeforeMount, OnMount } from "@monaco-editor/react";
import { Clock, FileCode, Lock } from 'lucide-react';

/** Monaco theme that matches the app's slate palette. */
const APP_THEME = 'syntaxarena-dark';

const defineAppTheme: BeforeMount = (monaco) => {
  monaco.editor.defineTheme(APP_THEME, {
    base: 'vs-dark',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#0f172a',
      'editorGutter.background': '#0f172a',
      'minimap.background': '#0f172a',
      'editor.lineHighlightBackground': '#1e293b80',
      'editorLineNumber.foreground': '#475569',
      'editorLineNumber.activeForeground': '#cbd5e1',
    },
  });
};

const resolveTheme = (theme?: string) => {
  if (!theme || theme === 'app' || theme === 'cyberpunk') return APP_THEME;
  return theme;
};

interface CodeEditorProps {
  code: string;
  setCode: (code: string) => void;
  language?: string;
  readOnly?: boolean;
  preventPaste?: boolean;
  theme?: string;
  activeLine?: number;
  filename?: string;
  timerValue?: string;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  code,
  setCode,
  language = "javascript",
  readOnly = false,
  preventPaste = false,
  theme = "app",
  activeLine,
  filename = "script.js",
  timerValue
}) => {
  const [showPasteWarning, setShowPasteWarning] = useState(false);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const monacoRef = useRef<Parameters<OnMount>[1] | null>(null);
  const [cursorPosition, setCursorPosition] = useState({ line: 1, column: 1 });
  const decorationsRef = useRef<string[]>([]);

  // Effect to update line highlight
  useEffect(() => {
    if (editorRef.current && monacoRef.current && activeLine) {
      decorationsRef.current = editorRef.current.deltaDecorations(decorationsRef.current, [
        {
          range: new monacoRef.current.Range(activeLine, 1, activeLine, 1),
          options: {
            isWholeLine: true,
            className: 'myLineDecoration',
            inlineClassName: 'myInlineDecoration'
          }
        }
      ]);
      editorRef.current.revealLineInCenter(activeLine);
    } else if (editorRef.current) {
      // Clear decorations if no active line
      decorationsRef.current = editorRef.current.deltaDecorations(decorationsRef.current, []);
    }
  }, [activeLine]);

  const handleEditorDidMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    // Track cursor position
    editor.onDidChangeCursorPosition((e) => {
      setCursorPosition({
        line: e.position.lineNumber,
        column: e.position.column
      });
    });

    // Add Highlight CSS
    const styleId = 'syntaxarena-monaco-line-highlight';
    if (!document.getElementById(styleId)) {
      const style = document.createElement('style');
      style.id = styleId;
      style.innerHTML = `
          .myLineDecoration { background: rgba(56, 189, 248, 0.18) !important; border-left: 2px solid #38bdf8; }
      `;
      document.head.appendChild(style);
    }

    // Prevent Paste Logic
    if (preventPaste) {
      editor.onKeyDown((e) => {
        if ((e.metaKey || e.ctrlKey) && e.code === 'KeyV') {
          e.preventDefault();
          e.stopPropagation();
          setShowPasteWarning(true);
          setTimeout(() => setShowPasteWarning(false), 2000);
        }
      });
    }
  };

  useEffect(() => {
    return () => {
      decorationsRef.current = [];
    };
  }, []);

  return (
    <div className="w-full h-full relative overflow-hidden flex flex-col bg-slate-900 border-l border-slate-800">
      {/* File tab bar */}
      <div className="flex bg-slate-950 h-9 shrink-0 select-none border-b border-slate-800">
        <div className="flex items-center bg-slate-900 border-t-2 border-sky-500 min-w-[120px] text-slate-200 text-xs px-3 gap-2">
          <FileCode size={14} className="text-sky-400" />
          <span>{filename}</span>
        </div>
        <div className="flex-1"></div>
      </div>

      {/* Main Editor Area */}
      <div className="flex-1 relative">
        {/* Paste Warning Overlay */}
        {showPasteWarning && (
          <div className="absolute top-10 left-1/2 transform -translate-x-1/2 bg-red-900/90 text-white px-6 py-3 rounded-lg border border-red-500 shadow-2xl z-50 flex items-center gap-3 ">
            <Lock size={20} />
            <span className="font-bold">Paste Disabled in Competitive Mode</span>
          </div>
        )}

        <Editor
          height="100%"
          language={language}
          value={code}
          onChange={(value) => setCode(value || "")}
          beforeMount={defineAppTheme}
          onMount={handleEditorDidMount}
          theme={resolveTheme(theme)}
          options={{
            minimap: { enabled: typeof window === 'undefined' || window.innerWidth >= 1024 },
            fontSize: 14,
            fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
            lineNumbers: "on",
            roundedSelection: false,
            scrollBeyondLastLine: true, // VS Code default
            readOnly: readOnly,
            automaticLayout: true,
            padding: { top: 10, bottom: 10 },
            cursorStyle: "line",
            cursorBlinking: "smooth",
            smoothScrolling: true,
            contextmenu: !preventPaste,
            bracketPairColorization: {
              enabled: true, // VS Code feature
            },
            renderLineHighlight: 'all',
          }}
        />
      </div>

      {/* Status bar */}
      <div className="h-6 bg-slate-950 border-t border-slate-800 text-slate-400 flex items-center justify-end gap-4 px-3 text-[11px] select-none shrink-0">
        {timerValue && (
          <div className="flex items-center gap-1 font-semibold text-slate-200">
            <Clock size={10} />
            <span>{timerValue}</span>
          </div>
        )}
        <span>Ln {cursorPosition.line}, Col {cursorPosition.column}</span>
        <span className="uppercase">{language}</span>
      </div>
    </div>
  );
};
