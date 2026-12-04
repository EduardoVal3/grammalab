import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { L2_PARENTHESES_PDA } from '@grammalab/formal-engine';
import { GrammarType } from '@prisma/client';
import request from 'supertest';
import { JwtAuthGuard, OptionalJwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { GrammarsController } from './grammars.controller';
import { GrammarsService } from './grammars.service';

const TEMPLATE_ID = 'a0000000-0000-4000-8000-000000000001';
const USER_GRAMMAR_ID = 'b0000000-0000-4000-8000-000000000001';
const OWNER_ID = 'c0000000-0000-4000-8000-000000000001';
const OTHER_USER_ID = 'c0000000-0000-4000-8000-000000000002';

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

const L2_DEF = {
  nonTerminals: ['S'],
  terminals: ['(', ')'],
  startSymbol: 'S',
  productions: [
    { left: 'S', right: ['(', 'S', ')'] },
    { left: 'S', right: [] },
  ],
  pdaConfig: L2_PARENTHESES_PDA,
};

describe('GrammarsController & GrammarsService (Subfase 2.2)', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  let ownerToken: string;
  let otherToken: string;

  const prismaMock = {
    grammar: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'test-secret' })],
      controllers: [GrammarsController],
      providers: [
        GrammarsService,
        JwtAuthGuard,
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

    jwtService = moduleRef.get(JwtService);
    ownerToken = await jwtService.signAsync({ sub: OWNER_ID, email: 'eduardo@unah.hn' });
    otherToken = await jwtService.signAsync({ sub: OTHER_USER_ID, email: 'otro@unah.hn' });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('GET /api/grammars lista plantillas y públicas para invitados, e incluye propias con JWT', async () => {
    prismaMock.grammar.findMany.mockResolvedValue([
      { id: TEMPLATE_ID, title: 'L1', type: GrammarType.REGULAR, isTemplate: true, isPublic: true },
    ]);

    const guestRes = await request(app.getHttpServer()).get('/api/grammars').expect(200);
    expect(guestRes.body).toHaveLength(1);
    expect(prismaMock.grammar.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: [{ isTemplate: true }, { isPublic: true }] },
      }),
    );

    await request(app.getHttpServer())
      .get('/api/grammars?type=REGULAR')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(prismaMock.grammar.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ isTemplate: true }, { isPublic: true }, { ownerId: OWNER_ID }],
          type: GrammarType.REGULAR,
        },
      }),
    );
  });

  it('GET /api/grammars/:id protege gramáticas privadas y valida UUID', async () => {
    await request(app.getHttpServer()).get('/api/grammars/no-es-uuid').expect(400);

    prismaMock.grammar.findUnique.mockResolvedValue({
      id: USER_GRAMMAR_ID,
      title: 'Privada',
      type: GrammarType.REGULAR,
      definitionJson: L1_DEF,
      isTemplate: false,
      isPublic: false,
      ownerId: OWNER_ID,
    });

    await request(app.getHttpServer()).get(`/api/grammars/${USER_GRAMMAR_ID}`).expect(403);
    await request(app.getHttpServer())
      .get(`/api/grammars/${USER_GRAMMAR_ID}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(403);

    const ownerRes = await request(app.getHttpServer())
      .get(`/api/grammars/${USER_GRAMMAR_ID}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(ownerRes.body.id).toBe(USER_GRAMMAR_ID);
  });

  it('POST /api/grammars exige JWT, valida con formal-engine y calcula el tipo autoritativamente', async () => {
    await request(app.getHttpServer())
      .post('/api/grammars')
      .send({ title: 'L2', definitionJson: L2_DEF })
      .expect(401);

    // Intento de crear gramática inválida (V ∩ Σ ≠ ∅)
    await request(app.getHttpServer())
      .post('/api/grammars')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: 'Inválida',
        definitionJson: {
          nonTerminals: ['S', 'a'],
          terminals: ['a'],
          startSymbol: 'S',
          productions: [{ left: 'S', right: ['a'] }],
        },
      })
      .expect(400);

    // Aunque el cliente envíe type: REGULAR para L2, el motor formal clasifica CONTEXT_FREE
    prismaMock.grammar.create.mockImplementation(({ data }) => ({
      id: USER_GRAMMAR_ID,
      ...data,
    }));

    const res = await request(app.getHttpServer())
      .post('/api/grammars')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: 'Mi L2',
        description: 'Paréntesis',
        type: 'REGULAR',
        definitionJson: L2_DEF,
        isPublic: true,
      })
      .expect(201);

    expect(res.body.type).toBe(GrammarType.CONTEXT_FREE);
    expect(res.body.isTemplate).toBe(false);
    expect(res.body.ownerId).toBe(OWNER_ID);
  });

  it('PATCH y DELETE /api/grammars/:id protegen plantillas oficiales y verifican dueño', async () => {
    // Plantilla oficial: inmutable
    prismaMock.grammar.findUnique.mockResolvedValue({
      id: TEMPLATE_ID,
      title: 'L1 Oficial',
      type: GrammarType.REGULAR,
      definitionJson: L1_DEF,
      isTemplate: true,
      isPublic: true,
      ownerId: null,
    });

    await request(app.getHttpServer())
      .patch(`/api/grammars/${TEMPLATE_ID}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Alterada' })
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/grammars/${TEMPLATE_ID}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(403);

    // Gramática propia: otro usuario no puede editar ni eliminar; dueño sí
    prismaMock.grammar.findUnique.mockResolvedValue({
      id: USER_GRAMMAR_ID,
      title: 'Original',
      type: GrammarType.REGULAR,
      definitionJson: L1_DEF,
      isTemplate: false,
      isPublic: false,
      ownerId: OWNER_ID,
    });

    await request(app.getHttpServer())
      .patch(`/api/grammars/${USER_GRAMMAR_ID}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ title: 'Hack' })
      .expect(403);

    prismaMock.grammar.update.mockResolvedValue({
      id: USER_GRAMMAR_ID,
      title: 'Actualizada',
      type: GrammarType.CONTEXT_FREE,
      definitionJson: L2_DEF,
      isTemplate: false,
      isPublic: true,
      ownerId: OWNER_ID,
    });

    const patchRes = await request(app.getHttpServer())
      .patch(`/api/grammars/${USER_GRAMMAR_ID}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Actualizada', definitionJson: L2_DEF, isPublic: true })
      .expect(200);
    expect(patchRes.body.type).toBe(GrammarType.CONTEXT_FREE);

    await request(app.getHttpServer())
      .delete(`/api/grammars/${USER_GRAMMAR_ID}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(204);
    expect(prismaMock.grammar.delete).toHaveBeenCalledWith({ where: { id: USER_GRAMMAR_ID } });
  });

  it('POST /api/grammars/validate clasifica Regular (Tipo 3), GLC (Tipo 2) y texto libre', async () => {
    const regularRes = await request(app.getHttpServer())
      .post('/api/grammars/validate')
      .send({ grammar: L1_DEF })
      .expect(200);
    expect(regularRes.body).toMatchObject({
      isValid: true,
      chomskyType: 'REGULAR',
      regularLinearity: 'RIGHT_LINEAR',
    });

    const textRes = await request(app.getHttpServer())
      .post('/api/grammars/validate')
      .send({ text: 'S -> (S) | ε' })
      .expect(200);
    expect(textRes.body).toMatchObject({
      isValid: true,
      chomskyType: 'CONTEXT_FREE',
    });
    expect(textRes.body.definition.startSymbol).toBe('S');
  });

  it('POST /api/grammars/simulate ejecuta AFD (L1), PDA (L2) y CYK (L2) determinísticamente', async () => {
    // AFD acepta "aab" y devuelve grafo
    const dfaOk = await request(app.getHttpServer())
      .post('/api/grammars/simulate')
      .send({ grammar: L1_DEF, input: 'aab', engine: 'DFA' })
      .expect(200);
    expect(dfaOk.body.accepted).toBe(true);
    expect(dfaOk.body.engine).toBe('DFA');
    expect(dfaOk.body.graph.nodes.length).toBeGreaterThanOrEqual(3);

    // AFD rechaza "aba" con failure exacto
    const dfaFail = await request(app.getHttpServer())
      .post('/api/grammars/simulate')
      .send({ grammar: L1_DEF, input: 'aba', engine: 'DFA' })
      .expect(200);
    expect(dfaFail.body.accepted).toBe(false);
    expect(dfaFail.body.failure.reason).toBe('NON_ACCEPTING_STATE');

    // AFD sobre L2 (Tipo 2) retorna 400
    await request(app.getHttpServer())
      .post('/api/grammars/simulate')
      .send({ grammar: L2_DEF, input: '(())', engine: 'DFA' })
      .expect(400);

    // PDA sobre L2 (con pdaConfig): acepta "(())", rechaza "(()" y "())"
    const pdaOk = await request(app.getHttpServer())
      .post('/api/grammars/simulate')
      .send({ grammar: L2_DEF, input: '(())', engine: 'PDA' })
      .expect(200);
    expect(pdaOk.body.accepted).toBe(true);
    expect(pdaOk.body.pda).toBeDefined();

    const pdaUnclosed = await request(app.getHttpServer())
      .post('/api/grammars/simulate')
      .send({ grammar: L2_DEF, input: '(()', engine: 'PDA' })
      .expect(200);
    expect(pdaUnclosed.body.accepted).toBe(false);
    expect(pdaUnclosed.body.failure.reason).toBe('STACK_NOT_EMPTY');

    const pdaUnderflow = await request(app.getHttpServer())
      .post('/api/grammars/simulate')
      .send({ grammar: L2_DEF, input: '())', engine: 'PDA' })
      .expect(200);
    expect(pdaUnderflow.body.accepted).toBe(false);
    expect(pdaUnderflow.body.failure.reason).toBe('STACK_UNDERFLOW');

    // CYK sobre L2: acepta "(())" con árbol y tabla; rechaza "(()"
    const cykOk = await request(app.getHttpServer())
      .post('/api/grammars/simulate')
      .send({ grammar: L2_DEF, input: '(())', engine: 'CYK' })
      .expect(200);
    expect(cykOk.body.accepted).toBe(true);
    expect(cykOk.body.engine).toBe('CYK');
    expect(cykOk.body.tree).toBeTruthy();
    expect(cykOk.body.table.length).toBe(4);

    const cykFail = await request(app.getHttpServer())
      .post('/api/grammars/simulate')
      .send({ grammar: L2_DEF, input: '(()', engine: 'CYK' })
      .expect(200);
    expect(cykFail.body.accepted).toBe(false);
    expect(cykFail.body.failure.reason).toBe('NOT_DERIVABLE');
  });

  it('bloquea inyección de campos protegidos (isTemplate/ownerId), borrado ajeno y simulación de gramática privada (Subfase 4.2)', async () => {
    await request(app.getHttpServer())
      .post('/api/grammars')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Inyección', definitionJson: L1_DEF, isTemplate: true })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/grammars')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Inyección', definitionJson: L1_DEF, ownerId: OTHER_USER_ID })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/grammars/${USER_GRAMMAR_ID}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ isTemplate: true })
      .expect(400);

    prismaMock.grammar.findUnique.mockResolvedValue({
      id: USER_GRAMMAR_ID,
      title: 'Privada',
      type: GrammarType.REGULAR,
      definitionJson: L1_DEF,
      isTemplate: false,
      isPublic: false,
      ownerId: OWNER_ID,
    });

    await request(app.getHttpServer())
      .delete(`/api/grammars/${USER_GRAMMAR_ID}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(403);
    expect(prismaMock.grammar.delete).not.toHaveBeenCalled();

    await request(app.getHttpServer())
      .post('/api/grammars/simulate')
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ grammarId: USER_GRAMMAR_ID, input: 'aab' })
      .expect(403);
  });
});
