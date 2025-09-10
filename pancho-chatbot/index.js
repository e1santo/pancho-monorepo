import express from "express";
import cors from "cors";
import fetch from "node-fetch";
import { ChatOpenAI } from "@langchain/openai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import * as dotenv from "dotenv";
import fs from "fs/promises";
import { formatResponse } from "./utils/formatResponse.js";

dotenv.config();

const app = express();
app.use(express.json());
app.use(cors({ origin: process.env.ALLOWED_ORIGIN || "*" }));

const openai = new ChatOpenAI({
  modelName: process.env.CHAT_MODEL || "gpt-4o",
  temperature: Number(process.env.CHAT_TEMPERATURE) || 0.5
});

const API_BASE_URL = process.env.API_BASE_URL || "http://127.0.0.1:3000";
const MEDIA_IMAGES_LIMIT = Number(process.env.MEDIA_IMAGES_LIMIT) || 3;
const MEDIA_VIDEOS_LIMIT = Number(process.env.MEDIA_VIDEOS_LIMIT) || 3;

// 🔹 helpers para obtener multimedia
async function searchImages(q) {
  if (!q) return [];
  const url = `${API_BASE_URL}/media/images/search?q=${encodeURIComponent(q)}&limit=${MEDIA_IMAGES_LIMIT}`;
  try {
    const res = await fetch(url);
    const data = await res.json();
    return data.items || [];
  } catch (err) {
    console.error("Error buscando imágenes:", err);
    return [];
  }
}

async function searchVideos(q) {
  if (!q) return [];
  const url = `${API_BASE_URL}/media/videos/search?q=${encodeURIComponent(q)}&limit=${MEDIA_VIDEOS_LIMIT}`;
  try {
    const res = await fetch(url);
    const data = await res.json();
    return data.items || [];
  } catch (err) {
    console.error("Error buscando videos:", err);
    return [];
  }
}

// 🔹 endpoint de salud
app.get("/health", (req, res) => {
  res.json({ status: "ok", name: "pancho-chatbot" });
});

// 🔹 endpoint de chat
app.post("/chat", async (req, res) => {
  try {
    const { message } = req.body;
    if (!message) {
      return res.status(400).json({ error: "Falta el parámetro 'message'" });
    }

    const systemPrompt = await fs.readFile("./prompts/system-prompt.txt", "utf-8");

    // buscar multimedia relevante
    const [images, videos] = await Promise.all([
      searchImages(message),
      searchVideos(message)
    ]);

    const aiResponse = await openai.call([
      new SystemMessage(systemPrompt),
      new HumanMessage(message)
    ]);

    const text = formatResponse(aiResponse.content);

    res.json({
      message: text,
      attachments: [
        ...images.map(img => ({ type: "image", ...img })),
        ...videos.map(vid => ({ type: "video", ...vid }))
      ]
    });

  } catch (err) {
    console.error("Error en /chat:", err);
    res.status(500).json({ error: "Error interno" });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Pancho Chatbot escuchando en http://localhost:${PORT}`);
});

