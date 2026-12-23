require("dotenv").config();

module.exports = {
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1",
  // llama-3.3-70b-versatile was retired from Groq; gpt-oss-120b is the
  // strongest general text model on the account as of Dec 2026.
  model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
  // Image-capable model, used only by the certificate-extraction fallback
  // when the uploaded certificate is an image rather than a PDF.
  visionModel: process.env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b",
};
