import { GoogleGenAI } from '@google/genai';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiProvider } from '@prisma/client';
import type { ChatTurn } from './assistant.prompts';

export interface ProviderGenerationRequest {
  systemPrompt: string;
  userPrompt: string;
  history?: ChatTurn[];
  fallbackText: string;
  temperature?: number;
  maxOutputTokens?: number;
}

export interface ProviderGenerationResult {
  text: string;
  provider: AiProvider;
  model: string | null;
  fallbackUsed: boolean;
  latencyMs: number;
}

const DEFAULT_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash',
  'gemma-4-26b-a4b-it',
];
const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile';
const DEFAULT_TIMEOUT_MS = 15_000;
const GROQ_CHAT_COMPLETIONS_URL = 'https://api.groq.com/openai/v1/chat/completions';

interface GroqChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

@Injectable()
export class AiProvidersService {
  private readonly logger = new Logger(AiProvidersService.name);

  constructor(private readonly config: ConfigService) {}

  async generate(request: ProviderGenerationRequest): Promise<ProviderGenerationResult> {
    const startedAt = Date.now();
    const timeoutMs = this.resolveTimeoutMs();

    const geminiKey = this.config.get<string>('GEMINI_API_KEY')?.trim();
    const geminiModels = this.resolveGeminiModels();

    if (geminiKey) {
      for (let i = 0; i < geminiModels.length; i += 1) {
        const geminiModel = geminiModels[i];
        try {
          const text = await this.callGemini(geminiKey, geminiModel, request, timeoutMs);
          if (text) {
            return {
              text,
              provider: AiProvider.GEMINI,
              model: geminiModel,
              fallbackUsed: i > 0,
              latencyMs: Date.now() - startedAt,
            };
          }
          this.logger.warn(
            `GEMINI (${geminiModel}) devolvió respuesta vacía; probando siguiente respaldo.`,
          );
        } catch (err) {
          this.logger.warn(
            `GEMINI (${geminiModel}) falló (${this.summarizeError(err)}); probando siguiente respaldo.`,
          );
        }
      }
    }

    const groqKey = this.config.get<string>('GROQ_API_KEY')?.trim();
    const groqModel =
      this.config.get<string>('GROQ_MODEL')?.trim() || DEFAULT_GROQ_MODEL;

    if (groqKey) {
      try {
        const text = await this.callGroq(groqKey, groqModel, request, timeoutMs);
        if (text) {
          return {
            text,
            provider: AiProvider.GROQ,
            model: groqModel,
            fallbackUsed: true,
            latencyMs: Date.now() - startedAt,
          };
        }
        this.logger.warn('GROQ devolvió respuesta vacía; usando FALLBACK_DETERMINISTIC.');
      } catch (err) {
        this.logger.warn(
          `GROQ falló (${this.summarizeError(err)}); degradando a FALLBACK_DETERMINISTIC.`,
        );
      }
    }

    return {
      text: request.fallbackText,
      provider: AiProvider.FALLBACK_DETERMINISTIC,
      model: null,
      fallbackUsed: true,
      latencyMs: Date.now() - startedAt,
    };
  }

  protected createGeminiClient(apiKey: string): GoogleGenAI {
    return new GoogleGenAI({ apiKey });
  }

  protected async callGemini(
    apiKey: string,
    model: string,
    request: ProviderGenerationRequest,
    timeoutMs: number,
  ): Promise<string> {
    const client = this.createGeminiClient(apiKey);
    const contents = [
      ...(request.history ?? []).map((turn) => ({
        role: turn.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: turn.content }],
      })),
      { role: 'user', parts: [{ text: request.userPrompt }] },
    ];

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error(`GEMINI_TIMEOUT_${timeoutMs}ms`));
      }, timeoutMs);
    });

    const needsReasoningHeadroom =
      model.startsWith('gemma-') || (model.includes('flash') && !model.includes('lite'));
    const maxOutputTokens = needsReasoningHeadroom
      ? Math.max(request.maxOutputTokens ?? 600, 1024)
      : (request.maxOutputTokens ?? 450);

    try {
      const response = await Promise.race([
        client.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: request.systemPrompt,
            temperature: request.temperature ?? 0.3,
            maxOutputTokens,
            abortSignal: controller.signal,
          },
        }),
        timeoutPromise,
      ]);

      return (response.text ?? '').trim();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  protected async callGroq(
    apiKey: string,
    model: string,
    request: ProviderGenerationRequest,
    timeoutMs: number,
  ): Promise<string> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error(`GROQ_TIMEOUT_${timeoutMs}ms`));
      }, timeoutMs);
    });

    const messages = [
      { role: 'system' as const, content: request.systemPrompt },
      ...(request.history ?? []).map((turn) => ({
        role: turn.role,
        content: turn.content,
      })),
      { role: 'user' as const, content: request.userPrompt },
    ];

    try {
      const response = await Promise.race([
        fetch(GROQ_CHAT_COMPLETIONS_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages,
            temperature: request.temperature ?? 0.3,
            max_tokens: request.maxOutputTokens ?? 450,
          }),
          signal: controller.signal,
        }),
        timeoutPromise,
      ]);

      if (!response.ok) {
        throw new Error(`GROQ_HTTP_${response.status}`);
      }

      const payload = (await response.json()) as GroqChatCompletionResponse;
      return (payload.choices?.[0]?.message?.content ?? '').trim();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private resolveGeminiModels(): string[] {
    const rawList =
      this.config.get<string>('GEMINI_MODELS')?.trim() ||
      this.config.get<string>('GEMINI_MODEL')?.trim() ||
      '';

    if (!rawList) return [...DEFAULT_GEMINI_MODELS];

    const parsed = Array.from(
      new Set(
        rawList
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    );
    return parsed.length > 0 ? parsed : [...DEFAULT_GEMINI_MODELS];
  }

  private resolveTimeoutMs(): number {
    const raw = Number(this.config.get<string>('AI_PROVIDER_TIMEOUT_MS'));
    if (Number.isFinite(raw) && raw >= 50) {
      return Math.floor(raw);
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private summarizeError(err: unknown): string {
    if (err && typeof err === 'object') {
      const status = (err as { status?: unknown; statusCode?: unknown }).status ??
        (err as { statusCode?: unknown }).statusCode;
      if (typeof status === 'number') {
        return `HTTP ${status}`;
      }
    }
    if (err instanceof Error) {
      return err.name === 'AbortError' ? 'TIMEOUT' : err.message.slice(0, 120);
    }
    return 'ERROR_DESCONOCIDO';
  }
}
