import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { L2_PARENTHESES_PDA } from '@grammalab/formal-engine';
import {
  AiInteractionType,
  AiProvider,
  ExerciseDifficulty,
  ExerciseMode,
  GrammarType,
} from '@prisma/client';
import request from 'supertest';
import { OptionalJwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { AiProvidersService } from './ai-providers.service';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';

const mockGenerateContent = jest.fn();

jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: {
      generateContent: mockGenerateContent,
    },
  })),
}));

const G_L2_ID = 'a0000000-0000-4000-8000-000000000002';
const EX_L2_CORR = 'b0000000-0000-4000-8000-000000000008';
const USER_ID = 'c0000000-0000-4000-8000-000000000001';

const L1_DEF = {
  nonTerminals: ['S', 'A', 'B'],
  terminals: ['a', 'b'],
  startSymbol: 'S',
  productions: [
    { left: 'S', right: ['a', 'S'] },
    { left: 'S', right: ['b', 'S'] },
    { left: 'S', right: ['a', 'A'] },
    { left: 'A', right: ['b', 'B'] },
    { left: 'B', right: [] },
  ],
};

const L2_GRAMMAR = {
  id: G_L2_ID,
  title: 'L2 — Paréntesis balanceados',
  description: 'Lenguaje libre de contexto { (^n )^n | n ≥ 0 }.',
  type: GrammarType.CONTEXT_FREE,
  isTemplate: true,
  isPublic: true,
  ownerId: null,
  definitionJson: {
    nonTerminals: ['S'],
    terminals: ['(', ')'],
    startSymbol: 'S',
    productions: [
      { left: 'S', right: ['(', 'S', ')'] },
      { left: 'S', right: [] },
    ],
    pdaConfig: L2_PARENTHESES_PDA,
  },
};

const L2_EXERCISE = {
  id: EX_L2_CORR,
  grammarId: G_L2_ID,
  mode: ExerciseMode.CORRECTION,
  difficulty: ExerciseDifficulty.INTERMEDIATE,
  prompt: 'Corrige la cadena "(()" para que pertenezca a L2.',
  payloadJson: { input: '(()' },
  expectedJson: { exampleCorrection: '(())' },
  grammar: L2_GRAMMAR,
};

describe('AssistantController & AssistantService (Subfase 3.2)', () => {
  let app: INestApplication;
  let userToken: string;
  let envValues: Record<string, string | undefined>;
  const originalFetch = global.fetch;

  const prismaMock = {
    exercise: {
      findUnique: jest.fn(),
    },
    grammar: {
      findUnique: jest.fn(),
    },
    aiInteraction: {
      create: jest.fn(),
    },
  };

  const configMock = {
    get: jest.fn((key: string, defaultValue?: string) => envValues[key] ?? defaultValue),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({ secret: 'test-secret' }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
      ],
      controllers: [AssistantController],
      providers: [
        AiProvidersService,
        AssistantService,
        OptionalJwtAuthGuard,
        { provide: PrismaService, useValue: prismaMock },
        { provide: ConfigService, useValue: configMock },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    const jwtService = moduleRef.get(JwtService);
    userToken = await jwtService.signAsync({ sub: USER_ID, email: 'eduardo@unah.hn' });
  });

  afterAll(async () => {
    global.fetch = originalFetch;
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    envValues = {
      GEMINI_API_KEY: 'test-gemini-key',
      GEMINI_MODEL: 'gemini-2.5-flash',
      GROQ_API_KEY: 'test-groq-key',
      GROQ_MODEL: 'llama-3.3-70b-versatile',
      AI_PROVIDER_TIMEOUT_MS: '2000',
    };
    global.fetch = jest.fn();
    prismaMock.exercise.findUnique.mockResolvedValue(L2_EXERCISE);
    prismaMock.grammar.findUnique.mockResolvedValue(L2_GRAMMAR);
    prismaMock.aiInteraction.create.mockImplementation(({ data }) => ({
      id: 'f0000000-0000-4000-8000-000000000001',
      createdAt: new Date('2026-12-03T21:30:00.000Z'),
      ...data,
    }));
  });

  it('POST /api/assistant/hint responde con GEMINI (Nivel 1 socrático sin PII) y registra en ai_interactions', async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: 'Piensa en cuántos símbolos "(" se apilan y cuántos ")" se necesitan para vaciar la pila.',
    });

    const res = await request(app.getHttpServer())
      .post('/api/assistant/hint')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        exerciseId: EX_L2_CORR,
        input: '(()',
        level: 1,
      })
      .expect(200);

    expect(res.body).toMatchObject({
      interactionId: 'f0000000-0000-4000-8000-000000000001',
      interactionType: AiInteractionType.HINT_L1,
      provider: AiProvider.GEMINI,
      model: 'gemini-2.5-flash',
      fallbackUsed: false,
      formalContext: {
        chomskyType: 'CONTEXT_FREE',
        accepted: false,
        halt: 'STACK_NOT_EMPTY',
      },
    });
    expect(res.body.message).toContain('pila');

    const geminiArg = mockGenerateContent.mock.calls[0][0];
    expect(geminiArg.config.systemInstruction).toContain('PROHIBIDO entregar la respuesta directa');
    expect(geminiArg.config.systemInstruction).not.toContain('eduardo@unah.hn');
    expect(JSON.stringify(geminiArg.contents)).not.toContain('eduardo@unah.hn');
    expect(global.fetch).not.toHaveBeenCalled();

    expect(prismaMock.aiInteraction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          exerciseId: EX_L2_CORR,
          userId: USER_ID,
          sessionKey: null,
          interactionType: AiInteractionType.HINT_L1,
          provider: AiProvider.GEMINI,
        }),
      }),
    );
  });

  it('POST /api/assistant/hint conmuta automáticamente a GROQ cuando GEMINI responde HTTP 429', async () => {
    const rateLimitError = Object.assign(new Error('Too Many Requests'), { status: 429 });
    mockGenerateContent.mockRejectedValueOnce(rateLimitError);

    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content:
                'Observa el contenido de la pila al leer el último carácter: aún queda un símbolo "(" pendiente.',
            },
          },
        ],
      }),
    });

    const res = await request(app.getHttpServer())
      .post('/api/assistant/hint')
      .set('x-session-key', 'guest-session-32')
      .send({
        exerciseId: EX_L2_CORR,
        input: '(()',
        level: 2,
      })
      .expect(200);

    expect(res.body).toMatchObject({
      interactionType: AiInteractionType.HINT_L2,
      provider: AiProvider.GROQ,
      model: 'llama-3.3-70b-versatile',
      fallbackUsed: true,
    });
    expect(res.body.message).toContain('pila');

    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.groq.com/openai/v1/chat/completions',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer test-groq-key',
        }),
      }),
    );

    const groqBody = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
    expect(groqBody.messages[0].content).toContain('PROHIBIDO dar la respuesta final literal');

    expect(prismaMock.aiInteraction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: null,
          sessionKey: 'guest-session-32',
          provider: AiProvider.GROQ,
          interactionType: AiInteractionType.HINT_L2,
        }),
      }),
    );
  });

  it('POST /api/assistant/explain conmuta a GROQ ante timeout de GEMINI', async () => {
    envValues.AI_PROVIDER_TIMEOUT_MS = '60';
    mockGenerateContent.mockImplementationOnce(
      () => new Promise(() => undefined), // Simula timeout sin resolver
    );

    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content:
                'El AFD consumió "aba" y terminó en q1, que no es de aceptación porque la cadena no termina en "ab".',
            },
          },
        ],
      }),
    });

    const res = await request(app.getHttpServer())
      .post('/api/assistant/explain')
      .send({
        grammar: L1_DEF,
        input: 'aba',
        engine: 'DFA',
        sessionKey: 'guest-explain',
      })
      .expect(200);

    expect(res.body).toMatchObject({
      interactionType: AiInteractionType.EXPLAIN_ERROR,
      provider: AiProvider.GROQ,
      fallbackUsed: true,
      formalContext: {
        chomskyType: 'REGULAR',
        accepted: false,
        halt: 'NON_ACCEPTING_STATE',
      },
    });
    expect(res.body.message).toContain('q1');
  });

  it('degrada limpiamente a FALLBACK_DETERMINISTIC sin HTTP 500 si ambos proveedores fallan o faltan claves', async () => {
    // Caso 1: Gemini 429 + Groq 503
    mockGenerateContent.mockRejectedValueOnce(
      Object.assign(new Error('Rate limit'), { status: 429 }),
    );
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 503,
      json: async () => ({ error: 'Service Unavailable' }),
    });

    const bothFailed = await request(app.getHttpServer())
      .post('/api/assistant/hint')
      .send({
        exerciseId: EX_L2_CORR,
        input: '(()',
        level: 3,
      })
      .expect(200);

    expect(bothFailed.body).toMatchObject({
      interactionType: AiInteractionType.HINT_L3,
      provider: AiProvider.FALLBACK_DETERMINISTIC,
      model: null,
      fallbackUsed: true,
    });
    expect(bothFailed.body.message).toContain('(())');

    // Caso 2: Sin claves configuradas (ni GEMINI_API_KEY ni GROQ_API_KEY)
    envValues.GEMINI_API_KEY = '';
    envValues.GROQ_API_KEY = '';
    jest.clearAllMocks();

    const noKeys = await request(app.getHttpServer())
      .post('/api/assistant/explain')
      .send({
        grammar: L1_DEF,
        input: 'aba',
      })
      .expect(200);

    expect(noKeys.body).toMatchObject({
      interactionType: AiInteractionType.EXPLAIN_ERROR,
      provider: AiProvider.FALLBACK_DETERMINISTIC,
      model: null,
      fallbackUsed: true,
    });
    expect(noKeys.body.message).toContain('q1');
    expect(mockGenerateContent).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('POST /api/assistant/chat recorta el historial a los últimos 6 mensajes y valida DTO estricto', async () => {
    mockGenerateContent.mockResolvedValueOnce({
      text: 'Un AFD tiene memoria finita; un PDA agrega una pila para contar anidamientos arbitrarios.',
    });

    const longHistory = Array.from({ length: 10 }, (_, idx) => ({
      role: idx % 2 === 0 ? 'user' : 'assistant',
      content: `Mensaje histórico #${idx + 1}`,
    }));

    const res = await request(app.getHttpServer())
      .post('/api/assistant/chat')
      .send({
        grammarId: G_L2_ID,
        input: '(()',
        message: '¿Por qué un AFD no puede reconocer L2?',
        history: longHistory,
      })
      .expect(200);

    expect(res.body).toMatchObject({
      interactionType: AiInteractionType.CHAT,
      provider: AiProvider.GEMINI,
      fallbackUsed: false,
    });

    const sentContents = mockGenerateContent.mock.calls[0][0].contents as Array<{
      role: string;
      parts: Array<{ text: string }>;
    }>;
    // 6 últimos del historial + 1 mensaje actual = 7 elementos
    expect(sentContents).toHaveLength(7);
    expect(sentContents[0].parts[0].text).toBe('Mensaje histórico #5');
    expect(sentContents[5].parts[0].text).toBe('Mensaje histórico #10');
    expect(sentContents[6].parts[0].text).toBe('¿Por qué un AFD no puede reconocer L2?');

    // Validación DTO estricta: nivel inválido (4) y propiedad no permitida
    await request(app.getHttpServer())
      .post('/api/assistant/hint')
      .send({ level: 4 })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/assistant/chat')
      .send({ message: 'hola', campoNoPermitido: true })
      .expect(400);
  });

  it('aplica rate limiting con @nestjs/throttler (HTTP 429 al superar el límite)', async () => {
    envValues.GEMINI_API_KEY = '';
    envValues.GROQ_API_KEY = '';

    // 15 solicitudes válidas (límite del controlador = 15 / 60s), la 16a debe responder 429.
    // Nota: creamos una instancia limpia de la app para no depender del conteo acumulado de otros tests.
    const throttledModule = await Test.createTestingModule({
      imports: [
        JwtModule.register({ secret: 'test-secret' }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 15 }]),
      ],
      controllers: [AssistantController],
      providers: [
        AiProvidersService,
        AssistantService,
        OptionalJwtAuthGuard,
        { provide: PrismaService, useValue: prismaMock },
        { provide: ConfigService, useValue: configMock },
      ],
    }).compile();

    const throttledApp = throttledModule.createNestApplication();
    throttledApp.setGlobalPrefix('api');
    throttledApp.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await throttledApp.init();

    try {
      for (let i = 0; i < 15; i += 1) {
        await request(throttledApp.getHttpServer())
          .post('/api/assistant/chat')
          .send({ message: `Consulta ${i + 1}` })
          .expect(200);
      }

      await request(throttledApp.getHttpServer())
        .post('/api/assistant/chat')
        .send({ message: 'Consulta 16 excedida' })
        .expect(429);
    } finally {
      await throttledApp.close();
    }
  });

  it('conmuta ante GEMINI 503 a GROQ, degrada chat ante timeout de GROQ sin exponer API keys y protege gramáticas privadas (Subfase 4.2)', async () => {
    // 1. Gemini 503 (5xx) -> conmuta automáticamente a Groq
    mockGenerateContent.mockRejectedValueOnce(
      Object.assign(new Error('Service Unavailable'), { status: 503 }),
    );
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: 'Respuesta pedagógica desde Groq tras 503 de Gemini.' } }],
      }),
    });

    const groqRes = await request(app.getHttpServer())
      .post('/api/assistant/hint')
      .send({ exerciseId: EX_L2_CORR, input: '(()', level: 1 })
      .expect(200);
    expect(groqRes.body.provider).toBe(AiProvider.GROQ);
    expect(groqRes.body.fallbackUsed).toBe(true);
    expect(JSON.stringify(groqRes.body)).not.toContain('test-gemini-key');
    expect(JSON.stringify(groqRes.body)).not.toContain('test-groq-key');

    // 2. Gemini 429 + Groq timeout -> chat degrada a FALLBACK_DETERMINISTIC con HTTP 200
    envValues.AI_PROVIDER_TIMEOUT_MS = '60';
    mockGenerateContent.mockRejectedValueOnce(
      Object.assign(new Error('Too Many Requests'), { status: 429 }),
    );
    (global.fetch as jest.Mock).mockImplementationOnce(() => new Promise(() => undefined));

    const fallbackChat = await request(app.getHttpServer())
      .post('/api/assistant/chat')
      .send({
        grammarId: G_L2_ID,
        input: '(()',
        message: '¿Por qué falla esta cadena en el PDA?',
      })
      .expect(200);
    expect(fallbackChat.body.provider).toBe(AiProvider.FALLBACK_DETERMINISTIC);
    expect(fallbackChat.body.fallbackUsed).toBe(true);
    expect(fallbackChat.body.model).toBeNull();
    expect(JSON.stringify(fallbackChat.body)).not.toContain('test-gemini-key');
    expect(JSON.stringify(fallbackChat.body)).not.toContain('test-groq-key');

    // 3. Bloqueo 403 sobre gramática o ejercicio privado ajeno
    const PRIVATE_GRAMMAR = {
      ...L2_GRAMMAR,
      id: 'a0000000-0000-4000-8000-000000000099',
      isTemplate: false,
      isPublic: false,
      ownerId: 'c0000000-0000-4000-8000-000000000099',
    };
    prismaMock.grammar.findUnique.mockResolvedValueOnce(PRIVATE_GRAMMAR);
    await request(app.getHttpServer())
      .post('/api/assistant/chat')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ grammarId: PRIVATE_GRAMMAR.id, message: 'Explícame esta gramática' })
      .expect(403);

    prismaMock.exercise.findUnique.mockResolvedValueOnce({
      ...L2_EXERCISE,
      grammar: PRIVATE_GRAMMAR,
    });
    await request(app.getHttpServer())
      .post('/api/assistant/hint')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ exerciseId: EX_L2_CORR, level: 1 })
      .expect(403);
  });

  it('conmuta entre modelos gratuitos de Gemini configurados en GEMINI_MODELS ante HTTP 429 antes de usar Groq', async () => {
    envValues.GEMINI_MODELS =
      'gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemma-4-26b-a4b-it';

    mockGenerateContent
      .mockRejectedValueOnce(Object.assign(new Error('Too Many Requests'), { status: 429 }))
      .mockResolvedValueOnce({
        text: 'Revisa qué símbolo queda pendiente en la pila al terminar la cadena.',
      });

    const res = await request(app.getHttpServer())
      .post('/api/assistant/hint')
      .send({ exerciseId: EX_L2_CORR, input: '(()', level: 1 })
      .expect(200);

    expect(res.body).toMatchObject({
      interactionType: AiInteractionType.HINT_L1,
      provider: AiProvider.GEMINI,
      model: 'gemini-3.1-flash-lite',
      fallbackUsed: true,
    });
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    expect(mockGenerateContent.mock.calls[0][0].model).toBe('gemini-3.5-flash-lite');
    expect(mockGenerateContent.mock.calls[1][0].model).toBe('gemini-3.1-flash-lite');
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
