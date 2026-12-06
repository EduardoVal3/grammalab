import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { PrismaService } from '../prisma/prisma.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';

const USER_ID = 'c0000000-0000-4000-8000-000000000010';
const CREATED_AT = new Date('2026-12-03T18:00:00.000Z');

describe('AuthController & AuthService (Subfase 4.2)', () => {
  let app: INestApplication;
  let jwtService: JwtService;

  const prismaMock = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    exerciseAttempt: {
      updateMany: jest.fn(),
    },
    aiInteraction: {
      updateMany: jest.fn(),
    },
  };

  async function buildAuthTestApp(): Promise<{
    testApp: INestApplication;
    jwt: JwtService;
  }> {
    const moduleRef = await Test.createTestingModule({
      imports: [
        JwtModule.register({ secret: 'test-auth-secret', signOptions: { expiresIn: '1h' } }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
      ],
      controllers: [AuthController],
      providers: [
        AuthService,
        JwtAuthGuard,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    const testApp = moduleRef.createNestApplication();
    testApp.setGlobalPrefix('api');
    testApp.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await testApp.init();

    return { testApp, jwt: moduleRef.get(JwtService) };
  }

  beforeAll(async () => {
    const built = await buildAuthTestApp();
    app = built.testApp;
    jwtService = built.jwt;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.exerciseAttempt.updateMany.mockResolvedValue({ count: 0 });
    prismaMock.aiInteraction.updateMany.mockResolvedValue({ count: 0 });
  });

  it('POST /api/auth/register crea usuario con bcrypt, normaliza email y nunca expone passwordHash', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockImplementation(({ data, select }) => {
      expect(select).toEqual({ id: true, name: true, email: true, createdAt: true });
      return {
        id: USER_ID,
        name: data.name,
        email: data.email,
        createdAt: CREATED_AT,
      };
    });

    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: '  Eduardo Valenzuela  ',
        email: 'EDUARDO@UNAH.HN',
        password: 'ClaveSegura123',
      })
      .expect(201);

    expect(res.body.user).toEqual({
      id: USER_ID,
      name: 'Eduardo Valenzuela',
      email: 'eduardo@unah.hn',
      createdAt: CREATED_AT.toISOString(),
    });
    expect(typeof res.body.accessToken).toBe('string');
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');

    const createCall = prismaMock.user.create.mock.calls[0][0];
    expect(createCall.data.email).toBe('eduardo@unah.hn');
    expect(createCall.data.passwordHash).not.toBe('ClaveSegura123');
    expect(await bcrypt.compare('ClaveSegura123', createCall.data.passwordHash)).toBe(true);

    // Correo duplicado -> 409 Conflict
    prismaMock.user.findUnique.mockResolvedValueOnce({ id: USER_ID });
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Otro',
        email: 'eduardo@unah.hn',
        password: 'ClaveSegura123',
      })
      .expect(409);
  });

  it('rechaza DTOs inválidos y propiedades extra no permitidas en register y login', async () => {
    // Email inválido
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'Ana', email: 'no-es-correo', password: 'ClaveSegura123' })
      .expect(400);

    // Contraseña < 8 caracteres y > 72 caracteres
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'Ana', email: 'ana@unah.hn', password: '123' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'Ana', email: 'ana@unah.hn', password: 'x'.repeat(73) })
      .expect(400);

    // Nombre demasiado corto
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'A', email: 'ana@unah.hn', password: 'ClaveSegura123' })
      .expect(400);

    // Campos extra prohibidos (role, passwordHash, isAdmin)
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Ana',
        email: 'ana@unah.hn',
        password: 'ClaveSegura123',
        role: 'ADMIN',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'ana@unah.hn',
        password: 'ClaveSegura123',
        passwordHash: 'inyeccion',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'ana@unah.hn', password: '' })
      .expect(400);
  });

  it('POST /api/auth/login valida credenciales con bcrypt, oculta passwordHash y responde 401 uniforme', async () => {
    const hash = await bcrypt.hash('ClaveSegura123', 4);
    prismaMock.user.findUnique.mockResolvedValue({
      id: USER_ID,
      name: 'Eduardo',
      email: 'eduardo@unah.hn',
      passwordHash: hash,
      createdAt: CREATED_AT,
    });

    const okRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'EDUARDO@unah.hn', password: 'ClaveSegura123' })
      .expect(200);

    expect(okRes.body.user).toEqual({
      id: USER_ID,
      name: 'Eduardo',
      email: 'eduardo@unah.hn',
      createdAt: CREATED_AT.toISOString(),
    });
    expect(okRes.body.user.passwordHash).toBeUndefined();
    expect(JSON.stringify(okRes.body)).not.toContain('passwordHash');
    expect(JSON.stringify(okRes.body)).not.toContain(hash);

    // Contraseña errónea
    const wrongPass = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'eduardo@unah.hn', password: 'Incorrecta' })
      .expect(401);

    // Correo inexistente
    prismaMock.user.findUnique.mockResolvedValueOnce(null);
    const missingUser = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'nadie@unah.hn', password: 'ClaveSegura123' })
      .expect(401);

    expect(wrongPass.body.message).toBe('Credenciales inválidas');
    expect(missingUser.body.message).toBe('Credenciales inválidas');
  });

  it('GET /api/auth/me exige JWT válido y nunca devuelve passwordHash', async () => {
    // Sin token / token malformado / firmado con otro secreto
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', 'Basic abc')
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', 'Bearer token.invalido.firma')
      .expect(401);

    const otherSecretToken = await new JwtService({ secret: 'otro-secreto' }).signAsync({
      sub: USER_ID,
      email: 'eduardo@unah.hn',
    });
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${otherSecretToken}`)
      .expect(401);

    // Token válido -> 200 con proyección pública
    const validToken = await jwtService.signAsync({ sub: USER_ID, email: 'eduardo@unah.hn' });
    prismaMock.user.findUnique.mockResolvedValueOnce({
      id: USER_ID,
      name: 'Eduardo',
      email: 'eduardo@unah.hn',
      createdAt: CREATED_AT,
    });

    const meRes = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(200);

    expect(meRes.body).toEqual({
      id: USER_ID,
      name: 'Eduardo',
      email: 'eduardo@unah.hn',
      createdAt: CREATED_AT.toISOString(),
    });
    expect(JSON.stringify(meRes.body)).not.toContain('passwordHash');

    // Usuario no encontrado -> 404
    prismaMock.user.findUnique.mockResolvedValueOnce(null);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${validToken}`)
      .expect(404);
  });

  it('aplica rate limiting HTTP 429 en /api/auth/login y /api/auth/register al superar 10 req/min', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);

    const loginApp = (await buildAuthTestApp()).testApp;
    try {
      for (let i = 0; i < 10; i += 1) {
        await request(loginApp.getHttpServer())
          .post('/api/auth/login')
          .send({ email: 'test@unah.hn', password: 'ClaveIncorrecta' })
          .expect(401);
      }

      await request(loginApp.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'test@unah.hn', password: 'ClaveIncorrecta' })
        .expect(429);
    } finally {
      await loginApp.close();
    }

    const registerApp = (await buildAuthTestApp()).testApp;
    prismaMock.user.findUnique.mockResolvedValue({ id: USER_ID });
    try {
      for (let i = 0; i < 10; i += 1) {
        await request(registerApp.getHttpServer())
          .post('/api/auth/register')
          .send({
            name: 'Estudiante',
            email: 'duplicado@unah.hn',
            password: 'ClaveSegura123',
          })
          .expect(409);
      }

      await request(registerApp.getHttpServer())
        .post('/api/auth/register')
        .send({
          name: 'Estudiante',
          email: 'duplicado@unah.hn',
          password: 'ClaveSegura123',
        })
        .expect(429);
    } finally {
      await registerApp.close();
    }
  });

  it('migra intentos e interacciones de invitado al registrarse o iniciar sesión (Subfase 5.0)', async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce(null);
    prismaMock.user.create.mockResolvedValueOnce({
      id: USER_ID,
      name: 'Invitado Nuevo',
      email: 'nuevo@ejemplo.edu',
      createdAt: CREATED_AT,
    });
    prismaMock.exerciseAttempt.updateMany.mockResolvedValueOnce({ count: 3 });
    prismaMock.aiInteraction.updateMany.mockResolvedValueOnce({ count: 2 });

    const regRes = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Invitado Nuevo',
        email: 'nuevo@ejemplo.edu',
        password: 'ClaveSegura123',
        sessionKey: 'guest-key-register',
      })
      .expect(201);

    expect(regRes.body.migratedAttempts).toBe(3);
    expect(prismaMock.exerciseAttempt.updateMany).toHaveBeenCalledWith({
      where: { sessionKey: 'guest-key-register', userId: null },
      data: { userId: USER_ID, sessionKey: null },
    });
    expect(prismaMock.aiInteraction.updateMany).toHaveBeenCalledWith({
      where: { sessionKey: 'guest-key-register', userId: null },
      data: { userId: USER_ID, sessionKey: null },
    });

    const hash = await bcrypt.hash('ClaveSegura123', 4);
    prismaMock.user.findUnique.mockResolvedValueOnce({
      id: USER_ID,
      name: 'Invitado Nuevo',
      email: 'nuevo@ejemplo.edu',
      passwordHash: hash,
      createdAt: CREATED_AT,
    });
    prismaMock.exerciseAttempt.updateMany.mockResolvedValueOnce({ count: 1 });
    prismaMock.aiInteraction.updateMany.mockResolvedValueOnce({ count: 0 });

    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('x-session-key', 'guest-key-header')
      .send({
        email: 'nuevo@ejemplo.edu',
        password: 'ClaveSegura123',
      })
      .expect(200);

    expect(loginRes.body.migratedAttempts).toBe(1);
    expect(prismaMock.exerciseAttempt.updateMany).toHaveBeenLastCalledWith({
      where: { sessionKey: 'guest-key-header', userId: null },
      data: { userId: USER_ID, sessionKey: null },
    });
  });
});
