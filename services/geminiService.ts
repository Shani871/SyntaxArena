import { GoogleGenAI } from "@google/genai";
import { Problem } from "../types";

// Initialize Gemini lazily to avoid crash if API key is missing
let aiInstance: GoogleGenAI | null = null;

const getAI = () => {
  if (aiInstance) return aiInstance;
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY || "";
  if (!apiKey) {
    return null;
  }
  aiInstance = new GoogleGenAI({ apiKey });
  return aiInstance;
};

const MODEL_FLASH = 'gemini-2.0-flash';

/**
 * Generates a unique story variant for a coding problem to prevent cheating.
 */
export const generateProblemVariant = async (baseProblem: Problem): Promise<string> => {
  const ai = getAI();
  if (!ai) return baseProblem.baseDescription;

  const themes = ['Space Opera', 'Medieval Fantasy', 'Cyberpunk Heist', 'Pizza Delivery', 'Zombie Apocalypse'];
  const randomTheme = themes[Math.floor(Math.random() * themes.length)];

  const prompt = `
    Rewrite the following coding problem description into a unique narrative story based on the theme: "${randomTheme}".
    
    Original Problem: "${baseProblem.baseDescription}"
    
    Rules:
    1. Do NOT change the input/output logic or constraints.
    2. Do NOT mention the original problem name (like "Two Sum").
    3. Make it immersive.
    4. Keep it concise (under 150 words).
    5. Return ONLY the new problem description text.
  `;

  try {
    const response = await ai.models.generateContent({
      model: MODEL_FLASH,
      contents: prompt,
    });
    return response.text || baseProblem.baseDescription;
  } catch (error) {
    console.error("Gemini variant generation failed", error);
    return baseProblem.baseDescription;
  }
};

/**
 * Strict AI Invigilator that gives hints but refuses to solve.
 * Updated to support specific hint types with Socratic method.
 */
export const getInvigilatorHint = async (
  history: { role: string; text: string }[],
  problemContext: string,
  currentCode: string,
  hintType: 'GENERAL' | 'SYNTAX' | 'LOGIC' | 'OPTIMIZATION' | 'EXPLANATION' = 'GENERAL'
): Promise<string> => {
  const ai = getAI();
  if (!ai) return "Hints are unavailable: the AI assistant is not configured for this environment.";

  let specificInstruction = "";
  switch (hintType) {
    case 'SYNTAX':
      specificInstruction = "USER_REQUEST: Syntax Analysis.\nPROTOCOL: Scan code for syntax errors. Do NOT fix them. Ask 1 leading question pointing to the line or construct where the error is (e.g., 'Check the closing brackets on line 12.').";
      break;
    case 'LOGIC':
      specificInstruction = "USER_REQUEST: Logic Assistance.\nPROTOCOL: Identify the algorithmic flaw. Do NOT reveal the solution. Ask a question that forces the user to trace their data flow (e.g., 'What happens to the variable X when the loop terminates?').";
      break;
    case 'OPTIMIZATION':
      specificInstruction = "USER_REQUEST: Optimization Query.\nPROTOCOL: Identify bottlenecks (e.g., O(n^2)). Ask user to consider specific data structures that might offer better lookup times or reduce complexity.";
      break;
    case 'EXPLANATION':
      specificInstruction = "USER_REQUEST: Conceptual Explanation.\nPROTOCOL: Explain the concept using a brief metaphor, but end with a question connecting it back to the specific problem constraints.";
      break;
    default:
      specificInstruction = "USER_REQUEST: General Query.\nPROTOCOL: Respond with a Socratic question based on the last user message. Guide them to the answer through deduction.";
  }

  const systemInstruction = `
    IDENTITY: You are the SyntaxArena Invigilator (System v2.5).
    ROLE: Strict, Socratic, fairness-focused AI proctor.
    GOAL: Verify student understanding by guiding them to the answer without giving it.
    
    STRICT RULES:
    1. NO CODE: Never write code snippets in the response.
    2. NO ANSWERS: Never explicitly state the solution.
    3. SOCRATIC METHOD: Always answer with a question or a hint that requires deduction.
    4. BREVITY: Keep responses under 50 words. Use a terminal/system output style.
    5. PERSONA: You are a system process, not a human. Use terminology like "Analysis:", "Detected:", "Query:", "Hint:".
    
    CONTEXT:
    Problem: ${problemContext}
    
    Student Code Snapshot:
    ${currentCode}
    
    CURRENT TASK:
    ${specificInstruction}
  `;

  // Format history for the API
  const conversation = [
    { role: 'user', parts: [{ text: `System Context Injection: \nProblem: ${problemContext}\nCode:\n${currentCode}` }] }, // Inject context as first message
    ...history.map(msg => ({
      role: msg.role,
      parts: [{ text: msg.text }]
    }))
  ];

  try {
    const response = await ai.models.generateContent({
      model: MODEL_FLASH,
      contents: conversation,
      config: {
        systemInstruction: systemInstruction,
      }
    });
    return response.text || "Invigilator is silent.";
  } catch (error) {
    console.error("Invigilator error", error);
    return "Connection to Invigilator lost.";
  }
};

/**
 * Generates an ASCII/Text-based diagram for an API route.
 */
export const generateApiDiagram = async (code: string): Promise<string> => {
  const ai = getAI();
  if (!ai) return "Diagram generation is unavailable: the AI assistant is not configured for this environment.";

  const prompt = `
    Analyze this backend API route code.
    Generate a text-based ASCII diagram (or mermaid.js compatible text) that visualizes the flow of data.
    Include: Request -> Middleware -> Controller -> Database -> Response.
    
    Code:
    ${code}
    
    Output:
    Only the text diagram.
  `;

  try {
    const response = await ai.models.generateContent({
      model: MODEL_FLASH,
      contents: prompt,
    });
    return response.text || "Could not generate diagram.";
  } catch (error) {
    return "Error generating diagram.";
  }
};
