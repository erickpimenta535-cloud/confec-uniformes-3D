import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const app = express();

// Carrega .env sem depender de biblioteca adicional. Variáveis já existentes têm prioridade.
function loadLocalEnv() {
  const envPath = path.join(projectRoot, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator < 1) continue;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}
loadLocalEnv();
const port = Number(process.env.PORT || 3000);

app.disable("x-powered-by");
app.use(express.json({ limit: "13mb" }));

const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const analysisRateLimits = new Map();
const roles = ["shirt_front", "shirt_back", "short_front", "short_back", "left_sleeve", "right_sleeve"];

const resultSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    is_uniform_board: { type: "boolean" },
    summary: { type: "string" },
    parts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          role: { type: "string", enum: roles },
          x: { type: "integer" },
          y: { type: "integer" },
          width: { type: "integer" },
          height: { type: "integer" },
          confidence: { type: "integer" },
          details: { type: "string" }
        },
        required: ["role", "x", "y", "width", "height", "confidence", "details"]
      }
    },
    missing_parts: { type: "array", items: { type: "string" } }
  },
  required: ["is_uniform_board", "summary", "parts", "missing_parts"]
};

function extractOutputText(response) {
  const parts = response?.candidates?.[0]?.content?.parts || [];
  return parts.map((part) => typeof part.text === "string" ? part.text : "").join("\n").trim();
}

function normalizePart(part) {
  if (!part || !roles.includes(part.role)) return null;
  const x = Math.max(0, Math.min(999, Math.round(Number(part.x))));
  const y = Math.max(0, Math.min(999, Math.round(Number(part.y))));
  const width = Math.max(1, Math.min(1000 - x, Math.round(Number(part.width))));
  const height = Math.max(1, Math.min(1000 - y, Math.round(Number(part.height))));
  const confidence = Math.max(0, Math.min(100, Math.round(Number(part.confidence))));
  if (![x, y, width, height, confidence].every(Number.isFinite) || width < 5 || height < 5) return null;
  return { role: part.role, x, y, width, height, confidence, details: String(part.details || "").slice(0, 240) };
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
});

app.post("/api/analyze-uniform", async (req, res) => {
  try {
    // Limite simples por IP para reduzir chamadas acidentais e abuso de custos.
    const clientId = req.ip || req.socket.remoteAddress || "local";
    const now = Date.now();
    let usage = analysisRateLimits.get(clientId);
    if (!usage || usage.resetAt <= now) {
      usage = { count: 0, resetAt: now + 60 * 60 * 1000 };
      analysisRateLimits.set(clientId, usage);
    }
    if (usage.count >= 8) {
      return res.status(429).json({ error: "Limite de 8 análises por hora atingido neste acesso. Tente novamente mais tarde." });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "O Gemini ainda não está configurado. Crie/preencha o arquivo .env na pasta do projeto com GEMINI_API_KEY."
      });
    }

    const imageDataUrl = req.body?.imageDataUrl;
    if (typeof imageDataUrl !== "string") {
      return res.status(400).json({ error: "Envie uma imagem para análise." });
    }
    const match = imageDataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/i);
    if (!match || !allowedMimeTypes.has(match[1].toLowerCase())) {
      return res.status(400).json({ error: "Formato inválido. Use JPG, PNG ou WEBP." });
    }
    const imageBytes = Buffer.from(match[2], "base64");
    if (!imageBytes.length || imageBytes.length > 8 * 1024 * 1024) {
      return res.status(413).json({ error: "A imagem deve ter no máximo 8 MB." });
    }

    usage.count += 1;
    if (analysisRateLimits.size > 5000) {
      for (const [ip, entry] of analysisRateLimits) if (entry.resetAt <= now) analysisRateLimits.delete(ip);
    }

    const prompt = [
      "Você é um analisador visual de pranchas de uniformes esportivos para um configurador 3D.",
      "Analise a imagem inteira e localize peças individuais que estejam visíveis nela.",
      "Identifique apenas estas classes quando estiverem realmente visíveis:",
      "shirt_front = frente da camisa (normalmente escudo, patrocínio frontal ou peito);",
      "shirt_back = costas da camisa (normalmente nome de atleta e número grande);",
      "short_front = frente do short; short_back = costas do short;",
      "left_sleeve e right_sleeve = mangas mostradas como peças independentes, não os pedaços de manga que fazem parte da camisa inteira.",
      "Para cada peça, retorne uma caixa delimitadora apertada ao redor do tecido daquela peça, incluindo a silhueta inteira e sem incluir as outras peças. Deixe apenas uma pequena margem externa.",
      "Coordenadas normalizadas de 0 a 1000 em relação à imagem original: x e y são o canto superior esquerdo; width e height são dimensões da caixa.",
      "Não confunda lado esquerdo da imagem com frente/costas: use os detalhes visuais para classificar.",
      "Não invente partes ausentes. Se a prancha não mostrar shorts ou um dos lados, deixe essa classe fora de parts e liste em missing_parts.",
      "Se for uma foto de uniforme vestido por uma pessoa, uma imagem de baixa qualidade ou uma composição que não permita separar as peças, informe isso em summary e use poucas caixas ou nenhuma.",
      "confidence é um número inteiro de 0 a 100 que representa sua confiança na classe e no recorte.",
      "Retorne as caixas sem sobreposição entre peças diferentes. Não inclua fundo, sombras longas, textos externos ou áreas vazias.",
      "A saída deve obedecer ao JSON Schema fornecido."
    ].join("\n");

    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(process.env.GEMINI_MODEL || "gemini-3.8-flash")}:generateContent`,
      {
        method: "POST",
        headers: {
          "x-goog-api-key": process.env.GEMINI_API_KEY,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          contents: [{
            role: "user",
            parts: [
              { text: prompt },
              { inlineData: { mimeType: match[1].toLowerCase(), data: match[2].replace(/\s/g, "") } }
            ]
          }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 1800,
            responseMimeType: "application/json",
            responseSchema: resultSchema
          }
        })
      }
    );

    const responseBody = await geminiResponse.json().catch(() => ({}));
    if (!geminiResponse.ok) {
      const apiMessage = responseBody?.error?.message || "A API Gemini recusou a análise.";
      const status = geminiResponse.status === 429 ? 429 : 502;
      return res.status(status).json({ error: `Falha na análise por IA: ${apiMessage}` });
    }

    const outputText = extractOutputText(responseBody);
    if (!outputText) {
      return res.status(502).json({ error: "A IA não retornou uma análise completa. Tente novamente." });
    }

    let analysis;
    try {
      analysis = JSON.parse(outputText);
    } catch {
      return res.status(502).json({ error: "A resposta da IA não veio em um formato válido. Tente novamente." });
    }

    const normalizedParts = (Array.isArray(analysis.parts) ? analysis.parts : [])
      .map(normalizePart)
      .filter(Boolean);
    // Mantém apenas a detecção de maior confiança por região, evitando duplicatas no mesmo campo.
    const bestByRole = new Map();
    for (const part of normalizedParts) {
      const current = bestByRole.get(part.role);
      if (!current || part.confidence > current.confidence) bestByRole.set(part.role, part);
    }

    return res.json({
      analysis: {
        is_uniform_board: Boolean(analysis.is_uniform_board),
        summary: String(analysis.summary || "Análise concluída.").slice(0, 500),
        parts: [...bestByRole.values()],
        missing_parts: Array.isArray(analysis.missing_parts) ? analysis.missing_parts.map(String).slice(0, 10) : []
      }
    });
  } catch (error) {
    console.error("Erro ao analisar prancha de uniforme:", error?.message || error);
    return res.status(500).json({ error: "Ocorreu um erro interno durante a análise. Confira o servidor e tente novamente." });
  }
});

const isProduction = process.env.NODE_ENV === "production";
if (isProduction) {
  const distPath = path.join(projectRoot, "dist");
  app.use(express.static(distPath));
  app.get("*", (_req, res) => res.sendFile(path.join(distPath, "index.html")));
} else {
  const vite = await createViteServer({
    root: projectRoot,
    server: { middlewareMode: true },
    appType: "spa"
  });
  app.use(vite.middlewares);
}

app.listen(port, () => {
  console.log(`\nRaiz Uniformes disponível em http://localhost:${port}`);
  console.log(process.env.GEMINI_API_KEY ? "Gemini configurado: chave detectada.\n" : "Gemini não configurado: adicione GEMINI_API_KEY ao arquivo .env.\n");
});
