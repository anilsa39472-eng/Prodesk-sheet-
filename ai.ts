import { GoogleGenAI } from "@google/genai";
import { SheetData } from "../types";

/**
 * Analyzes spreadsheet data using Gemini AI.
 * We instantiate GoogleGenAI inside the function to ensure the most up-to-date 
 * environment variables (API Key) are used, as per best practices.
 */
export const analyzeSheetData = async (data: SheetData, prompt: string) => {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    
    // Convert a snippet of data to a readable string for the model
    const sampleData = Object.entries(data)
      .slice(0, 100)
      .map(([key, val]) => {
        const [col, row] = key.split('-');
        const colName = String.fromCharCode(65 + parseInt(col));
        const rowNum = parseInt(row) + 1;
        return `${colName}${rowNum}: ${val.value}${val.computedValue ? ` (Result: ${val.computedValue})` : ''}`;
      })
      .join('\n');
    
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: [{
        parts: [{
          text: `You are an expert data analyst for ProDesk Sheet. 
Analyze this spreadsheet snippet and answer the user's request accurately.
If the request is to "analyze", provide a summary of trends or notable data points.

Spreadsheet Snippet:
${sampleData || 'No data currently in sheet.'}

User Request: ${prompt}`
        }]
      }],
      config: {
        temperature: 0.7,
        topP: 0.95,
      }
    });

    return response.text || "Analysis completed, but no text was returned.";
  } catch (error: any) {
    console.error("AI Analysis Error Details:", error);
    // Return a more descriptive error if available
    const errorMsg = error?.message || "Internal connection error";
    return `AI Analysis Failed: ${errorMsg}. Please try again in a moment.`;
  }
};

/**
 * Generates formulas based on natural language requests.
 */
export const generateFormulas = async (request: string) => {
    try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: [{
              parts: [{
                text: `Generate a spreadsheet formula for the following request: "${request}". 
                Respond ONLY with the formula string starting with '=', e.g., =SUM(A1:A10). 
                Do not include markdown formatting or explanations.`
              }]
            }],
            config: {
                temperature: 0.2,
            }
        });
        const formula = response.text?.trim() || "#ERROR!";
        return formula.startsWith('=') ? formula : `=${formula}`;
    } catch (err) {
        console.error("Formula Generation Error:", err);
        return "#AI_UNAVAILABLE";
    }
};