import "server-only";

/** A second free AI service, asked only when Google's models are all busy. Off until somebody adds its key, because what people type then goes to that company too. */
export const second = () => {
  const key = process.env.AI_SECOND_KEY;
  return key ? { key, name: process.env.AI_SECOND_NAME || "Groq", url: process.env.AI_SECOND_URL || "https://api.groq.com/openai/v1", models: (process.env.AI_SECOND_MODEL || "openai/gpt-oss-120b,openai/gpt-oss-20b").split(",").map((m) => m.trim()).filter(Boolean) } : null;
};
export const aiReady = () => !!(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY);
export type Helpers = { main: string; spare: string | null };
/** The companies that receive what people type, by the names people know them by. */
export const helpers = (): Helpers => (process.env.GEMINI_API_KEY ? { main: "Google", spare: second()?.name ?? null } : { main: "OpenAI", spare: null });
