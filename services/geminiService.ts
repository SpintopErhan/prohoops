
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const getCoachFeedback = async (score: number, lastShotResult: string): Promise<string> => {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `You are an enthusiastic basketball coach. The player just ${lastShotResult}. Their total score is ${score}. Give a very short, punchy, 1-sentence feedback or encouragement in English.`,
      config: {
        temperature: 0.8,
        maxOutputTokens: 100,
        thinkingConfig: { thinkingBudget: 50 },
      }
    });
    return response.text || "Great shot!";
  } catch (error) {
    console.error("Gemini Error:", error);
    return lastShotResult === 'scored' ? "Excellent!" : "Try again!";
  }
};
