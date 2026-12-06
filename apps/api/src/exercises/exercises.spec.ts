import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { L2_PARENTHESES_PDA } from '@grammalab/formal-engine';
import { ExerciseDifficulty, ExerciseMode, GrammarType } from '@prisma/client';
import request from 'supertest';
import { OptionalJwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { ExercisesController } from './exercises.controller';
import { ExercisesService } from './exercises.service';

const G_L1_ID = 'a0000000-0000-4000-8000-000000000001';
const G_L2_ID = 'a0000000-0000-4000-8000-000000000002';
const EX_L1_MEM = 'b0000000-0000-4000-8000-000000000001';
const EX_L2_MULTI = 'b0000000-0000-4000-8000-000000000003';
const EX_L2_CLASS = 'b0000000-0000-4000-8000-000000000005';
const EX_L1_CORR = 'b0000000-0000-4000-8000-000000000007';
const EX_L2_CORR = 'b0000000-0000-4000-8000-000000000008';
const USER_ID = 'c0000000-0000-4000-8000-000000000001';

const L1_GRAMMAR = {
  id: G_L1_ID,
  title: 'L1 — Cadenas sobre {a, b} que terminan en ab',
  description: 'Lenguaje regular',
  type: GrammarType.REGULAR,
  isTemplate: true,
  isPublic: true,
  ownerId: null,
  definitionJson: {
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
  },
};

const L2_GRAMMAR = {
  id: G_L2_ID,
  title: 'L2 — Paréntesis balanceados',
  description: 'Lenguaje libre de contexto',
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

describe('ExercisesController & ExercisesService (Subfase 2.3)', () => {
  let app: INestApplication;
  let userToken: string;
  let otherToken: string;

  const prismaMock = {
    grammar: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    exercise: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    exerciseAttempt: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'test-secret' })],
      controllers: [ExercisesController],
      providers: [
        ExercisesService,
        OptionalJwtAuthGuard,
        { provide: PrismaService, useValue: prismaMock },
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
    otherToken = await jwtService.signAsync({
      sub: 'c0000000-0000-4000-8000-000000000099',
      email: 'otro@unah.hn',
    });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.exerciseAttempt.create.mockImplementation(({ data }) => ({
      id: 'd0000000-0000-4000-8000-000000000001',
      createdAt: new Date('2026-12-03T21:00:00.000Z'),
      ...data,
    }));
  });

  it('GET /api/exercises filtra por mode, difficulty y grammarType sin exponer expectedJson', async () => {
    prismaMock.exercise.findMany.mockResolvedValue([
      {
        id: EX_L1_MEM,
        grammarId: G_L1_ID,
        mode: ExerciseMode.MEMBERSHIP,
        difficulty: ExerciseDifficulty.BASIC,
        prompt: '¿La cadena «aab» pertenece a L1?',
        payloadJson: { input: 'aab' },
        isTemplate: true,
        createdAt: new Date(),
        grammar: L1_GRAMMAR,
      },
    ]);

    const res = await request(app.getHttpServer())
      .get('/api/exercises?mode=MEMBERSHIP&difficulty=BASIC&grammarType=REGULAR')
      .expect(200);

    expect(res.body).toHaveLength(1);
    expect(res.body[0].expectedJson).toBeUndefined();
    expect(prismaMock.exercise.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          mode: ExerciseMode.MEMBERSHIP,
          difficulty: ExerciseDifficulty.BASIC,
          grammar: expect.objectContaining({ type: GrammarType.REGULAR }),
        }),
      }),
    );
  });

  it('POST /api/exercises/generate genera y persiste ejercicios deterministas para los 3 modos', async () => {
    prismaMock.grammar.findUnique.mockResolvedValue(L2_GRAMMAR);
    prismaMock.exercise.create.mockImplementation(({ data }) => ({
      id: 'e0000000-0000-4000-8000-000000000001',
      grammarId: data.grammarId,
      mode: data.mode,
      difficulty: data.difficulty,
      prompt: data.prompt,
      payloadJson: data.payloadJson,
      isTemplate: data.isTemplate,
      createdAt: new Date(),
      grammar: L2_GRAMMAR,
    }));

    const res = await request(app.getHttpServer())
      .post('/api/exercises/generate')
      .send({
        grammarId: G_L2_ID,
        mode: ExerciseMode.CORRECTION,
        difficulty: ExerciseDifficulty.INTERMEDIATE,
        seed: 77,
      })
      .expect(201);

    expect(res.body.mode).toBe(ExerciseMode.CORRECTION);
    expect(res.body.isTemplate).toBe(false);
    expect(typeof res.body.payloadJson.input).toBe('string');
    expect(res.body.expectedJson).toBeUndefined();
    expect(prismaMock.exercise.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          grammarId: G_L2_ID,
          isTemplate: false,
          expectedJson: expect.objectContaining({ exampleCorrection: expect.any(String) }),
        }),
      }),
    );
  });

  it('POST /api/exercises/:id/evaluate evalúa MEMBERSHIP individual y selección múltiple (JWT e invitado)', async () => {
    // 1. MEMBERSHIP individual sobre L1 con usuario JWT
    prismaMock.exercise.findUnique.mockResolvedValue({
      id: EX_L1_MEM,
      grammarId: G_L1_ID,
      mode: ExerciseMode.MEMBERSHIP,
      difficulty: ExerciseDifficulty.BASIC,
      prompt: '¿aab pertenece a L1?',
      payloadJson: { input: 'aab' },
      expectedJson: { accepted: true },
      grammar: L1_GRAMMAR,
    });

    const jwtRes = await request(app.getHttpServer())
      .post(`/api/exercises/${EX_L1_MEM}/evaluate`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ answer: { accepted: true }, hintsUsed: 1 })
      .expect(200);

    expect(jwtRes.body.isCorrect).toBe(true);
    expect(jwtRes.body.diagnostic.accepted).toBe(true);
    expect(prismaMock.exerciseAttempt.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          exerciseId: EX_L1_MEM,
          userId: USER_ID,
          sessionKey: null,
          isCorrect: true,
          hintsUsed: 1,
        }),
      }),
    );

    // 2. MEMBERSHIP múltiple sobre L2 con invitado (sessionKey) seleccionando trampa "()()"
    prismaMock.exercise.findUnique.mockResolvedValue({
      id: EX_L2_MULTI,
      grammarId: G_L2_ID,
      mode: ExerciseMode.MEMBERSHIP,
      difficulty: ExerciseDifficulty.CHALLENGE,
      prompt: 'Selecciona cadenas en L2.',
      payloadJson: { candidates: ['()()', '(())', '(()))', '((()))', '()'] },
      expectedJson: { validStrings: ['(())', '((()))', '()'] },
      grammar: L2_GRAMMAR,
    });

    const guestFail = await request(app.getHttpServer())
      .post(`/api/exercises/${EX_L2_MULTI}/evaluate`)
      .send({
        answer: { selectedStrings: ['()()', '(())', '()'] },
        sessionKey: 'guest-session-123',
      })
      .expect(200);

    expect(guestFail.body.isCorrect).toBe(false);
    expect(guestFail.body.diagnostic.falsePositives).toEqual(['()()']);
    expect(guestFail.body.diagnostic.missingValid).toEqual(['((()))']);
    expect(guestFail.body.diagnostic.primaryFailure.halt).toBe('NO_TRANSITION');
    expect(prismaMock.exerciseAttempt.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: null,
          sessionKey: 'guest-session-123',
          isCorrect: false,
        }),
      }),
    );
  });

  it('POST /api/exercises/:id/evaluate evalúa CLASSIFICATION determinísticamente con justificación', async () => {
    prismaMock.exercise.findUnique.mockResolvedValue({
      id: EX_L2_CLASS,
      grammarId: G_L2_ID,
      mode: ExerciseMode.CLASSIFICATION,
      difficulty: ExerciseDifficulty.INTERMEDIATE,
      prompt: 'Clasifica L2 y justifica.',
      payloadJson: {
        options: ['REGULAR', 'CONTEXT_FREE'],
        justifications: [
          { id: 'RIGHT_LINEAR', text: 'Lineal derecha' },
          { id: 'NESTED_NONTERMINAL', text: 'S -> (S) no es lineal' },
        ],
      },
      expectedJson: { chomskyType: 'CONTEXT_FREE', justificationId: 'NESTED_NONTERMINAL' },
      grammar: L2_GRAMMAR,
    });

    const wrongJust = await request(app.getHttpServer())
      .post(`/api/exercises/${EX_L2_CLASS}/evaluate`)
      .send({
        answer: { chomskyType: 'CONTEXT_FREE', justificationId: 'RIGHT_LINEAR' },
        sessionKey: 'guest-1',
      })
      .expect(200);

    expect(wrongJust.body.isCorrect).toBe(false);
    expect(wrongJust.body.diagnostic.typeCorrect).toBe(true);
    expect(wrongJust.body.diagnostic.justificationCorrect).toBe(false);

    const okRes = await request(app.getHttpServer())
      .post(`/api/exercises/${EX_L2_CLASS}/evaluate`)
      .send({
        answer: { chomskyType: 'CONTEXT_FREE', justificationId: 'NESTED_NONTERMINAL' },
        sessionKey: 'guest-1',
      })
      .expect(200);

    expect(okRes.body.isCorrect).toBe(true);
    expect(okRes.body.diagnostic.actualType).toBe('CONTEXT_FREE');
  });

  it('POST /api/exercises/:id/evaluate valida CORRECTION con el motor formal (acepta cualquier corrección válida y diagnostica fallos L2)', async () => {
    // En L1 ("aba"), tanto "ab" como "abab" son correcciones válidas según el motor (no solo exampleCorrection)
    prismaMock.exercise.findUnique.mockResolvedValue({
      id: EX_L1_CORR,
      grammarId: G_L1_ID,
      mode: ExerciseMode.CORRECTION,
      difficulty: ExerciseDifficulty.BASIC,
      prompt: 'Corrige aba para L1.',
      payloadJson: { input: 'aba' },
      expectedJson: { exampleCorrection: 'ab' },
      grammar: L1_GRAMMAR,
    });

    const altValid = await request(app.getHttpServer())
      .post(`/api/exercises/${EX_L1_CORR}/evaluate`)
      .send({ answer: { correctedInput: 'abab' }, sessionKey: 'guest-2' })
      .expect(200);

    expect(altValid.body.isCorrect).toBe(true);
    expect(altValid.body.diagnostic.editDistance).toBe(1);

    // En L2 ("(()"), enviar "())" falla con STACK_UNDERFLOW y sugiere "()"
    prismaMock.exercise.findUnique.mockResolvedValue({
      id: EX_L2_CORR,
      grammarId: G_L2_ID,
      mode: ExerciseMode.CORRECTION,
      difficulty: ExerciseDifficulty.INTERMEDIATE,
      prompt: 'Corrige (() para L2.',
      payloadJson: { input: '(()' },
      expectedJson: { exampleCorrection: '(())' },
      grammar: L2_GRAMMAR,
    });

    const l2Fail = await request(app.getHttpServer())
      .post(`/api/exercises/${EX_L2_CORR}/evaluate`)
      .set('x-session-key', 'guest-header-99')
      .send({ answer: { correctedInput: '())' } })
      .expect(200);

    expect(l2Fail.body.isCorrect).toBe(false);
    expect(l2Fail.body.diagnostic.halt).toBe('STACK_UNDERFLOW');
    expect(l2Fail.body.diagnostic.failureIndex).toBe(2);
    expect(l2Fail.body.diagnostic.minimalCorrection.text).toBe('()');
    expect(prismaMock.exerciseAttempt.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ sessionKey: 'guest-header-99' }),
      }),
    );
  });

  it('GET /api/exercises/progress calcula precisión, rachas e historial para JWT e invitados', async () => {
    // Historial ordenado del más reciente al más antiguo: ✓, ✓, ✗, ✓
    prismaMock.exerciseAttempt.findMany.mockResolvedValue([
      {
        id: 'att-4',
        exerciseId: EX_L2_CORR,
        isCorrect: true,
        hintsUsed: 0,
        createdAt: new Date('2026-12-03T20:04:00Z'),
        exercise: { id: EX_L2_CORR, mode: ExerciseMode.CORRECTION, difficulty: ExerciseDifficulty.INTERMEDIATE, prompt: 'P4', grammarId: G_L2_ID },
      },
      {
        id: 'att-3',
        exerciseId: EX_L1_MEM,
        isCorrect: true,
        hintsUsed: 1,
        createdAt: new Date('2026-12-03T20:03:00Z'),
        exercise: { id: EX_L1_MEM, mode: ExerciseMode.MEMBERSHIP, difficulty: ExerciseDifficulty.BASIC, prompt: 'P3', grammarId: G_L1_ID },
      },
      {
        id: 'att-2',
        exerciseId: EX_L2_CLASS,
        isCorrect: false,
        hintsUsed: 2,
        createdAt: new Date('2026-12-03T20:02:00Z'),
        exercise: { id: EX_L2_CLASS, mode: ExerciseMode.CLASSIFICATION, difficulty: ExerciseDifficulty.INTERMEDIATE, prompt: 'P2', grammarId: G_L2_ID },
      },
      {
        id: 'att-1',
        exerciseId: EX_L1_MEM,
        isCorrect: true,
        hintsUsed: 0,
        createdAt: new Date('2026-12-03T20:01:00Z'),
        exercise: { id: EX_L1_MEM, mode: ExerciseMode.MEMBERSHIP, difficulty: ExerciseDifficulty.BASIC, prompt: 'P1', grammarId: G_L1_ID },
      },
    ]);

    const res = await request(app.getHttpServer())
      .get('/api/exercises/progress')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    expect(res.body).toMatchObject({
      identity: 'user',
      totalAttempts: 4,
      correctAttempts: 3,
      accuracy: 75,
      currentStreak: 2,
      bestStreak: 2,
    });
    expect(res.body.completedExerciseIds).toEqual([EX_L2_CORR, EX_L1_MEM]);
    expect(res.body.byMode.MEMBERSHIP).toEqual({ total: 2, correct: 2 });
    expect(res.body.byMode.CLASSIFICATION).toEqual({ total: 1, correct: 0 });
    expect(res.body.byMode.CORRECTION).toEqual({ total: 1, correct: 1 });

    // Invitado con sessionKey en query
    await request(app.getHttpServer())
      .get('/api/exercises/progress?sessionKey=guest-abc')
      .expect(200);
    expect(prismaMock.exerciseAttempt.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { sessionKey: 'guest-abc' } }),
    );
  });

  it('protege privacidad, valida UUID/DTO y oculta expectedJson en exercises (Subfase 4.2)', async () => {
    await request(app.getHttpServer()).get('/api/exercises/id-invalido').expect(400);

    const PRIVATE_EX_ID = 'b0000000-0000-4000-8000-000000000099';
    const PRIVATE_GRAMMAR = {
      ...L1_GRAMMAR,
      id: 'a0000000-0000-4000-8000-000000000099',
      isTemplate: false,
      isPublic: false,
      ownerId: USER_ID,
    };

    const PRIVATE_EX_PUBLIC = {
      id: PRIVATE_EX_ID,
      grammarId: PRIVATE_GRAMMAR.id,
      mode: ExerciseMode.MEMBERSHIP,
      difficulty: ExerciseDifficulty.BASIC,
      prompt: 'Ejercicio privado',
      payloadJson: { input: 'aab' },
      isTemplate: false,
      createdAt: new Date(),
      grammar: PRIVATE_GRAMMAR,
    };

    prismaMock.exercise.findUnique.mockResolvedValue(PRIVATE_EX_PUBLIC);

    // Invitado y otro usuario no pueden consultar ni evaluar ejercicio de gramática privada ajena
    await request(app.getHttpServer()).get(`/api/exercises/${PRIVATE_EX_ID}`).expect(403);
    await request(app.getHttpServer())
      .get(`/api/exercises/${PRIVATE_EX_ID}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(403);

    prismaMock.exercise.findUnique.mockResolvedValueOnce({
      ...PRIVATE_EX_PUBLIC,
      expectedJson: { accepted: true },
    });
    await request(app.getHttpServer())
      .post(`/api/exercises/${PRIVATE_EX_ID}/evaluate`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ answer: { accepted: true } })
      .expect(403);

    // El dueño sí puede acceder y nunca recibe expectedJson, ownerId ni isPublic
    const ownerRes = await request(app.getHttpServer())
      .get(`/api/exercises/${PRIVATE_EX_ID}`)
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);
    expect(ownerRes.body.expectedJson).toBeUndefined();
    expect(ownerRes.body.grammar.ownerId).toBeUndefined();
    expect(ownerRes.body.grammar.isPublic).toBeUndefined();
    const selectArg = prismaMock.exercise.findUnique.mock.calls.at(-1)?.[0]?.select;
    expect(selectArg?.expectedJson).toBeUndefined();

    // Rechaza campos extra no permitidos en evaluate
    await request(app.getHttpServer())
      .post(`/api/exercises/${PRIVATE_EX_ID}/evaluate`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ answer: { accepted: true }, isCorrect: true })
      .expect(400);

    // POST /api/exercises/generate sobre gramática privada ajena -> 403
    prismaMock.grammar.findUnique.mockResolvedValueOnce(PRIVATE_GRAMMAR);
    await request(app.getHttpServer())
      .post('/api/exercises/generate')
      .set('Authorization', `Bearer ${otherToken}`)
      .send({
        grammarId: PRIVATE_GRAMMAR.id,
        mode: ExerciseMode.MEMBERSHIP,
        difficulty: ExerciseDifficulty.BASIC,
      })
      .expect(403);
  });

  it('oculta grammar.type en ejercicios CLASSIFICATION e incluye gramáticas privadas propias en GET /api/exercises (Subfase 5.0)', async () => {
    const classExercise = {
      id: EX_L2_CLASS,
      grammarId: G_L2_ID,
      mode: ExerciseMode.CLASSIFICATION,
      difficulty: ExerciseDifficulty.INTERMEDIATE,
      prompt: 'Clasifica la gramática.',
      payloadJson: { options: ['REGULAR', 'CONTEXT_FREE'] },
      isTemplate: true,
      createdAt: new Date(),
      grammar: L2_GRAMMAR,
    };

    prismaMock.exercise.findMany.mockResolvedValueOnce([
      classExercise,
      {
        id: EX_L1_MEM,
        grammarId: G_L1_ID,
        mode: ExerciseMode.MEMBERSHIP,
        difficulty: ExerciseDifficulty.BASIC,
        prompt: '¿aab pertenece a L1?',
        payloadJson: { input: 'aab' },
        isTemplate: true,
        createdAt: new Date(),
        grammar: L1_GRAMMAR,
      },
    ]);

    const listRes = await request(app.getHttpServer())
      .get('/api/exercises')
      .set('Authorization', `Bearer ${userToken}`)
      .expect(200);

    expect(listRes.body[0].grammar.type).toBeNull();
    expect(listRes.body[1].grammar.type).toBe(GrammarType.REGULAR);
    expect(prismaMock.exercise.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          grammar: expect.objectContaining({
            OR: [{ isTemplate: true }, { isPublic: true }, { ownerId: USER_ID }],
          }),
        }),
      }),
    );

    prismaMock.exercise.findUnique.mockResolvedValueOnce(classExercise);
    const detailRes = await request(app.getHttpServer())
      .get(`/api/exercises/${EX_L2_CLASS}`)
      .expect(200);
    expect(detailRes.body.grammar.type).toBeNull();

    prismaMock.grammar.findUnique.mockResolvedValueOnce(L2_GRAMMAR);
    prismaMock.exercise.create.mockResolvedValueOnce({
      ...classExercise,
      id: 'e0000000-0000-4000-8000-000000000050',
      isTemplate: false,
    });
    const genRes = await request(app.getHttpServer())
      .post('/api/exercises/generate')
      .send({
        grammarId: G_L2_ID,
        mode: ExerciseMode.CLASSIFICATION,
        difficulty: ExerciseDifficulty.BASIC,
        seed: 50,
      })
      .expect(201);
    expect(genRes.body.grammar.type).toBeNull();
  });
});
