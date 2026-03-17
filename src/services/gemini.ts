import { GoogleGenAI, GenerateContentResponse, Modality } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export interface Recipe {
  id: string;
  title: string;
  ingredients: string[];
  instructions: string;
  time: string;
  difficulty: string;
}

export const analyzeImages = async (base64Images: string[]): Promise<string[]> => {
  const model = "gemini-3-flash-preview";
  const parts = base64Images.map(data => ({
    inlineData: {
      mimeType: "image/jpeg",
      data: data.split(',')[1] || data
    }
  }));

  const response = await ai.models.generateContent({
    model,
    contents: [{
      parts: [
        ...parts,
        { text: "Перечисли все продукты и ингредиенты, которые ты видишь на этих изображениях. Верни только список через запятую на русском языке." }
      ]
    }]
  });

  const text = response.text || "";
  return text.split(',').map(s => s.trim()).filter(s => s.length > 0);
};

export const generateRecipes = async (ingredients: string[], preferences: any): Promise<Recipe[]> => {
  const model = "gemini-3-flash-preview";
  const prompt = `У меня есть следующие ингредиенты: ${ingredients.join(', ')}. 
  Учти предпочтения: Диета - ${preferences.diet}, Аллергии - ${preferences.allergies.join(', ')}, Дополнительно - ${preferences.customPreferences}.
  Предложи 3 рецепта. Ответ должен быть в формате JSON массива объектов с полями: id (строка), title (название), ingredients (массив строк), instructions (строка с шагами), time (время), difficulty (сложность).`;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      responseMimeType: "application/json"
    }
  });

  try {
    return JSON.parse(response.text || "[]");
  } catch (e) {
    console.error("Failed to parse recipes", e);
    return [];
  }
};

export const chatWithChef = async (message: string, context: string): Promise<string> => {
  const model = "gemini-3-flash-preview";
  const response = await ai.models.generateContent({
    model,
    contents: `Ты - опытный шеф-повар "AI-Кулинар". Твоя задача - помогать пользователю с рецептами и советами по готовке. 
    Контекст текущих ингредиентов: ${context}.
    Пользователь говорит: ${message}`,
  });

  return response.text || "Извините, я не смог придумать ответ.";
};

export const speakText = async (text: string): Promise<string | null> => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data || null;
  } catch (e) {
    console.error("TTS failed", e);
    return null;
  }
};
