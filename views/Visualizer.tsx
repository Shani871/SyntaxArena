import React, { useState } from 'react';
import { Box, Cpu, Languages, RefreshCcw, PlayCircle, BookOpen, Share2, FileCode, FileText, Check, ChevronRight, ChevronLeft, PauseCircle, Square, Play } from 'lucide-react';
import { CodeEditor } from '../components/CodeEditor';
import { generateApiDiagram } from '../services/geminiService';
import { apiService, getErrorMessage } from '../services/apiService';
import { VisualizerStep } from '../types';
import { readStorage, storageKeys, writeStorage } from '../utils/storage';

/** The execution visualizer accepts free-form code; infer its language for the backend prompt. */
const detectCodeLanguage = (source: string): string => {
  if (/\b(public\s+class|System\.out\.|public\s+static\s+void)\b/.test(source)) return 'java';
  if (/^\s*(def |import |from \S+ import )/m.test(source) || /\bprint\(/.test(source) && !/console\.log/.test(source)) return 'python';
  return 'javascript';
};

const CODE_FILENAMES: Record<string, string> = { java: 'Main.java', python: 'main.py', javascript: 'script.js' };

export const Visualizer: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'EXECUTION' | 'STORY' | 'DIAGRAM' | 'CONCEPT'>('EXECUTION');

  // Execution State
  const [code, setCode] = useState(`function factorial(n) {
  if (n === 0) return 1;
  return n * factorial(n - 1);
}`);
  const [steps, setSteps] = useState<VisualizerStep[]>([]);
  const [currentStepIndex, setCurrentStepIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [visualizeError, setVisualizeError] = useState<string | null>(null);
  const codeLanguage = React.useMemo(() => detectCodeLanguage(code), [code]);

  // Timer State
  const [timer, setTimer] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  // Timer Logic
  React.useEffect(() => {
    let interval: any;
    if (isTimerRunning) {
      interval = setInterval(() => {
        setTimer(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isTimerRunning]);

  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Playback Logic
  React.useEffect(() => {
    let interval: any;
    if (isPlaying && steps.length > 0) {
      interval = setInterval(() => {
        setCurrentStepIndex(prev => {
          if (prev < steps.length - 1) return prev + 1;
          setIsPlaying(false);
          return prev;
        });
      }, 1500);
    }
    return () => clearInterval(interval);
  }, [isPlaying, steps]);

  const handleStep = (direction: 'next' | 'prev') => {
    if (direction === 'next' && currentStepIndex < steps.length - 1) setCurrentStepIndex(currentStepIndex + 1);
    if (direction === 'prev' && currentStepIndex > 0) setCurrentStepIndex(currentStepIndex - 1);
  };

  // Story/Concept State
  const [storyCode, setStoryCode] = useState(`// Paste code here to get a story...`);
  const [apiCode, setApiCode] = useState(`app.get('/users/:id', async (req, res) => {
  const user = await db.users.find(req.params.id);
  res.json(user);
});`);

  const [concept, setConcept] = useState("JWT Authentication");
  const [language, setLanguage] = useState("English");
  const [difficulty, setDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Beginner');
  const [outputContent, setOutputContent] = useState("");
  const [contentLoading, setContentLoading] = useState(false);

  // Save to docs state
  const [saveSuccess, setSaveSuccess] = useState(false);

  const handleVisualize = async () => {
    setLoading(true);
    setVisualizeError(null);
    setIsPlaying(false);
    try {
      const result = await apiService.visualizeExecution(code, codeLanguage);
      setSteps(
        result.map((step, index) => ({
          step: step.step || index + 1,
          description: step.description,
          line: step.line ?? null,
          changedVariables: step.variables ?? {},
        })),
      );
      setCurrentStepIndex(0);
    } catch (error) {
      setSteps([]);
      setCurrentStepIndex(-1);
      setVisualizeError(getErrorMessage(error, 'Could not visualize this code. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleExplainConcept = async () => {
    setContentLoading(true);
    try {
      const result = await apiService.simplifyConcept(concept, language, difficulty);
      setOutputContent(result || 'No explanation was returned. Please try again.');
    } catch (error) {
      setOutputContent(getErrorMessage(error, 'Could not generate an explanation.'));
    } finally {
      setContentLoading(false);
    }
  };

  const handleGenerateStory = async () => {
    setContentLoading(true);
    try {
      const result = await apiService.generateCodeStory(storyCode, language);
      setOutputContent(result || 'No story was returned. Please try again.');
    } catch (error) {
      setOutputContent(getErrorMessage(error, 'Could not generate a story.'));
    } finally {
      setContentLoading(false);
    }
  };

  const handleGenerateDiagram = async () => {
    setContentLoading(true);
    try {
      const result = await generateApiDiagram(apiCode);
      setOutputContent(result);
    } catch (error) {
      console.error("Diagram generation error:", error);
    } finally {
      setContentLoading(false);
    }
  };

  // Save AI output as a new document
  const handleSaveAsDocument = () => {
    let title = '';
    let category = 'AI Generated';
    let content = '';

    if (activeTab === 'EXECUTION' && steps.length > 0) {
      title = 'Execution Flow Analysis';
      category = 'Code Analysis';
      content = steps.map(s => `## Step ${s.step}\n\n${s.description}`).join('\n\n');
    } else if (outputContent) {
      switch (activeTab) {
        case 'STORY':
          title = 'Code Story';
          category = 'Code Stories';
          break;
        case 'DIAGRAM':
          title = 'API Flow Diagram';
          category = 'API Documentation';
          break;
        case 'CONCEPT':
          title = `${concept} Explained`;
          category = 'Concept Guides';
          break;
      }
      content = outputContent;
    }

    if (!content) return;

    // Create new document and save to localStorage for Documentation to pick up
    const newDoc = {
      id: Date.now().toString(),
      title,
      category,
      content,
      lastUpdated: 'Just now'
    };

    // Get existing docs from localStorage
    const existingDocs = readStorage<any[]>(storageKeys.documents, []);
    existingDocs.push(newDoc);
    writeStorage(storageKeys.documents, existingDocs);

    // Show success feedback
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  const hasContent = activeTab === 'EXECUTION' ? steps.length > 0 : !!outputContent;

  return (
    <div className="h-full bg-slate-900 flex flex-col overflow-hidden text-sm">

      {/* Header Tabs */}
      <div className="flex border-b border-slate-800 bg-slate-800/50 overflow-x-auto">
        <button
          onClick={() => setActiveTab('EXECUTION')}
          className={`px-4 py-3 flex items-center gap-2 text-xs font-bold whitespace-nowrap ${activeTab === 'EXECUTION' ? 'bg-slate-900 text-white border-t-2 border-t-cyber-purple' : 'text-slate-400 hover:bg-slate-800/50'}`}
        >
          <Cpu size={14} /> Execution Flow
        </button>
        <button
          onClick={() => setActiveTab('STORY')}
          className={`px-4 py-3 flex items-center gap-2 text-xs font-bold whitespace-nowrap ${activeTab === 'STORY' ? 'bg-slate-900 text-white border-t-2 border-t-cyber-neon' : 'text-slate-400 hover:bg-slate-800/50'}`}
        >
          <BookOpen size={14} /> Code Story
        </button>
        <button
          onClick={() => setActiveTab('DIAGRAM')}
          className={`px-4 py-3 flex items-center gap-2 text-xs font-bold whitespace-nowrap ${activeTab === 'DIAGRAM' ? 'bg-slate-900 text-white border-t-2 border-t-cyber-blue' : 'text-slate-400 hover:bg-slate-800/50'}`}
        >
          <Share2 size={14} /> API Visualizer
        </button>
        <button
          onClick={() => setActiveTab('CONCEPT')}
          className={`px-4 py-3 flex items-center gap-2 text-xs font-bold whitespace-nowrap ${activeTab === 'CONCEPT' ? 'bg-slate-900 text-white border-t-2 border-t-cyber-danger' : 'text-slate-400 hover:bg-slate-800/50'}`}
        >
          <Languages size={14} /> Concept Simplifier
        </button>
      </div>

      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">

        {/* EXECUTION MODE */}
        {activeTab === 'EXECUTION' && (
          <div className="w-full h-full flex flex-col lg:flex-row">
            <div className="w-full lg:w-1/2 h-1/2 lg:h-full flex flex-col border-b lg:border-b-0 lg:border-r border-slate-800">
              <div className="flex justify-between items-center p-2 bg-slate-800/50 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-300 pl-2 font-bold">Input Code</span>
                  <div className="flex items-center gap-1 bg-slate-900 rounded p-0.5 border border-slate-700">
                    {!isTimerRunning ? (
                      <button onClick={() => setIsTimerRunning(true)} className="p-1 hover:bg-slate-800 rounded text-green-500" title="Start Timer">
                        <Play size={10} fill="currentColor" />
                      </button>
                    ) : (
                      <button onClick={() => setIsTimerRunning(false)} className="p-1 hover:bg-slate-800 rounded text-red-500" title="Stop Timer">
                        <Square size={10} fill="currentColor" />
                      </button>
                    )}
                    <span className={`text-[10px] font-mono px-1 min-w-[50px] text-center ${isTimerRunning ? 'text-white' : 'text-slate-500'}`}>
                      {formatTime(timer)}
                    </span>
                  </div>
                </div>
                <button onClick={handleVisualize} disabled={loading} className="px-3 py-1 bg-cyber-purple text-white rounded text-xs flex items-center gap-1">
                  {loading ? <RefreshCcw className="animate-spin" size={12} /> : <PlayCircle size={12} />} Run
                </button>
              </div>
              <CodeEditor
                code={code}
                setCode={setCode}
                language={codeLanguage}
                filename={CODE_FILENAMES[codeLanguage] ?? 'script.js'}
                activeLine={currentStepIndex >= 0 ? steps[currentStepIndex]?.line ?? undefined : undefined}
                timerValue={formatTime(timer)}
              />
            </div>
            <div className="w-full lg:w-1/2 h-1/2 lg:h-full bg-slate-900 p-4 pb-24 overflow-y-auto">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-xs font-bold text-slate-400 uppercase">Execution Steps</h3>
                {steps.length > 0 && (
                  <button
                    onClick={handleSaveAsDocument}
                    className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-2 transition-all ${saveSuccess
                      ? 'bg-green-600 text-white'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                      }`}
                  >
                    {saveSuccess ? <Check size={12} /> : <FileText size={12} />}
                    {saveSuccess ? 'Saved!' : 'Save as Doc'}
                  </button>
                )}
              </div>
              {visualizeError && (
                <div role="alert" className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
                  {visualizeError}
                </div>
              )}
              {steps.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center mt-20 text-slate-500">
                  <Cpu size={48} className="mb-4 opacity-20" />
                  <p className="text-sm">Run visualization to see step-by-step execution</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Timeline connector */}
                  <div className="relative">
                    {steps.map((step, idx) => (
                      <div key={idx} className="relative flex gap-4 group">
                        {/* Vertical line connector */}
                        {idx < steps.length - 1 && (
                          <div className="absolute left-3 top-8 w-0.5 h-full bg-gradient-to-b from-cyber-purple/50 to-transparent" />
                        )}

                        {/* Step number circle */}
                        <div className="relative z-10 w-6 h-6 rounded-full bg-gradient-to-br from-cyber-purple to-purple-600 text-white flex items-center justify-center text-xs font-bold shrink-0 group-hover:scale-110 transition-transform">
                          {step.step}
                        </div>

                        {/* Step content card */}
                        <div className="flex-1 bg-slate-800/50 border border-slate-800 rounded-lg p-4 hover:border-cyber-purple/50 transition-all duration-300 group-hover:-translate-y-0.5">
                          {/* Line number badge */}
                          {(step as any).line && (
                            <div className="inline-block px-2 py-1 bg-slate-900 border border-cyber-blue/30 rounded text-xs text-cyber-blue font-mono mb-2">
                              Line {(step as any).line}
                            </div>
                          )}

                          {/* Description */}
                          <p className="text-slate-300 text-sm leading-relaxed mb-2">{step.description}</p>

                          {/* Variables changed */}
                          {Object.keys(step.changedVariables).length > 0 && (
                            <div className="bg-slate-900 border border-slate-700 p-3 rounded text-xs font-mono mt-3">
                              <div className="text-slate-400 uppercase text-[10px] font-bold mb-2">Variables</div>
                              <div className="space-y-1">
                                {Object.entries(step.changedVariables).map(([key, value]) => (
                                  <div key={key} className="flex gap-2">
                                    <span className="text-[#4EC9B0]">{key}</span>
                                    <span className="text-slate-500">=</span>
                                    <span className="text-[#CE9178]">{JSON.stringify(value)}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )
        }

        {/* STORY & DIAGRAM & CONCEPT Shared Layout */}
        {
          activeTab !== 'EXECUTION' && (
            <div className="w-full h-full flex flex-col lg:flex-row">
              <div className="w-full lg:w-1/2 h-1/2 lg:h-full flex flex-col border-b lg:border-b-0 lg:border-r border-slate-800">
                {/* Controls */}
                <div className="p-4 bg-slate-800/50 border-b border-slate-800 space-y-4">
                  {activeTab === 'CONCEPT' && (
                    <input
                      value={concept}
                      onChange={(e) => setConcept(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 p-2 rounded text-white text-xs"
                      placeholder="Enter concept (e.g. Database Indexing)"
                    />
                  )}

                  <div className="flex flex-wrap gap-4">
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="bg-slate-900 border border-slate-800 p-2 rounded text-white text-xs flex-1 min-w-[100px]"
                    >
                      <option>English</option>
                      <option>Spanish</option>
                      <option>French</option>
                      <option>German</option>
                      <option>Gujarati</option>
                      <option>Telugu</option>
                      <option>Kannada</option>
                    </select>

                    {activeTab === 'CONCEPT' && (
                      <select
                        value={difficulty}
                        onChange={(e) => setDifficulty(e.target.value as any)}
                        className="bg-slate-900 border border-slate-800 p-2 rounded text-white text-xs flex-1 min-w-[100px]"
                      >
                        <option>Beginner</option>
                        <option>Intermediate</option>
                        <option>Advanced</option>
                      </select>
                    )}

                    <button
                      onClick={activeTab === 'STORY' ? handleGenerateStory : activeTab === 'DIAGRAM' ? handleGenerateDiagram : handleExplainConcept}
                      disabled={contentLoading}
                      className="px-4 py-2 bg-cyber-blue text-white rounded text-xs font-bold disabled:opacity-50 flex-1 min-w-[80px]"
                    >
                      {contentLoading ? "Generating..." : "Generate"}
                    </button>
                  </div>
                </div>

                {/* Editor for Story/Diagram input */}
                {activeTab !== 'CONCEPT' && (
                  <div className="flex-1 min-h-0 flex flex-col">
                    <div className="bg-slate-800/50 px-2 py-1 text-xs text-slate-300">Input Code</div>
                    <CodeEditor
                      code={activeTab === 'STORY' ? storyCode : apiCode}
                      setCode={activeTab === 'STORY' ? setStoryCode : setApiCode}
                    />
                  </div>
                )}
              </div>

              {/* Output Panel */}
              <div className="w-full lg:w-1/2 h-1/2 lg:h-full bg-slate-900 p-6 pb-24 overflow-y-auto border-t lg:border-t-0">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-xs font-bold text-slate-400 uppercase flex items-center gap-2">
                    <FileCode size={14} /> AI Output
                  </h3>
                  {outputContent && (
                    <button
                      onClick={handleSaveAsDocument}
                      className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-2 transition-all ${saveSuccess
                        ? 'bg-green-600 text-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                        }`}
                    >
                      {saveSuccess ? <Check size={12} /> : <FileText size={12} />}
                      {saveSuccess ? 'Saved!' : 'Save as Doc'}
                    </button>
                  )}
                </div>
                {outputContent ? (
                  <div className="prose prose-invert prose-sm font-mono whitespace-pre-wrap leading-relaxed text-slate-300">
                    {outputContent}
                  </div>
                ) : (
                  <div className="text-slate-500 text-center mt-20">
                    {activeTab === 'STORY' && "Paste code and click Generate to see the story."}
                    {activeTab === 'DIAGRAM' && "Paste API route and click Generate to see the flow."}
                    {activeTab === 'CONCEPT' && "Enter a concept to get a simplified explanation."}
                  </div>
                )}
              </div>
            </div>
          )
        }

      </div >
    </div >
  );
};
