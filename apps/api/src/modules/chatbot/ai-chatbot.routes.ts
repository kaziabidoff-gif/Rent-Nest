// Feature: AI Chatbot Assistant (Maisha)
import { Router } from "express";
import { prisma } from "../../core/db";
import { rateLimit } from "../../core/rate-limit";
import { sendChatbotError } from "./ai-chatbot.errors";
import { createChatbotService, type ChatReply } from "./ai-chatbot.service";

type Service = { chat(body: unknown): Promise<ChatReply> };

/** Public (visitors can ask before signing up), so per-IP limits protect the Gemini quota. */
export function createChatbotRouter({
  service = createChatbotService({ db: prisma }),
  perMinute = 10,
  perHour = 100,
}: { service?: Service; perMinute?: number; perHour?: number } = {}) {
  const router = Router();
  router.post(
    "/",
    rateLimit({ windowMs: 60_000, max: perMinute }),
    rateLimit({ windowMs: 60 * 60_000, max: perHour }),
    async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      try {
        return res.json({ success: true, data: await service.chat(req.body) });
      } catch (error) {
        return sendChatbotError(res, error);
      }
    },
  );
  return router;
}

export default createChatbotRouter();
