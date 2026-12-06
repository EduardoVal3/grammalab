import { Controller, Get, INestApplication } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import request from 'supertest';
import { parseCorsOrigins } from './config/cors.util';
import { applySecurityHeaders } from './config/security-headers.util';
import { PrismaExceptionFilter } from './filters/prisma-exception.filter';

@Controller('test-security')
class TestSecurityController {
  @Get('cors-ok')
  ok() {
    return { ok: true };
  }

  @Get('p2002')
  p2002() {
    throw new Prisma.PrismaClientKnownRequestError('Unique constraint failed on email_key in users', {
      code: 'P2002',
      clientVersion: '6.19.3',
    });
  }

  @Get('p2025')
  p2025() {
    throw new Prisma.PrismaClientKnownRequestError('Record to update not found in table grammars', {
      code: 'P2025',
      clientVersion: '6.19.3',
    });
  }

  @Get('p2003')
  p2003() {
    throw new Prisma.PrismaClientKnownRequestError('Foreign key constraint failed on grammar_id', {
      code: 'P2003',
      clientVersion: '6.19.3',
    });
  }

  @Get('p2023')
  p2023() {
    throw new Prisma.PrismaClientKnownRequestError('Inconsistent column data uuid syntax', {
      code: 'P2023',
      clientVersion: '6.19.3',
    });
  }

  @Get('p1001')
  p1001() {
    throw new Prisma.PrismaClientKnownRequestError(
      'Can\'t reach database server at postgresql://secret:pass@db:5432/grammalab',
      {
        code: 'P1001',
        clientVersion: '6.19.3',
      },
    );
  }

  @Get('validation')
  validation() {
    throw new Prisma.PrismaClientValidationError('Invalid argument in prisma.grammar.create()', {
      clientVersion: '6.19.3',
    });
  }
}

describe('Security Hardening: CORS & PrismaExceptionFilter (Subfase 4.2)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TestSecurityController],
    }).compile();

    app = moduleRef.createNestApplication();
    const { httpAdapter } = app.get(HttpAdapterHost);
    app.setGlobalPrefix('api');
    app.use((_req: unknown, res: { setHeader(n: string, v: string): unknown }, next: () => void) => {
      applySecurityHeaders(res, true);
      next();
    });
    app.enableCors({
      origin: parseCorsOrigins('https://grammalab.vercel.app/, *, https://*.evil.com', 'production'),
      credentials: true,
    });
    app.useGlobalFilters(new PrismaExceptionFilter(httpAdapter));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('parseCorsOrigins normaliza barras, descarta comodines y bloquea abierto en producción', () => {
    expect(
      parseCorsOrigins('https://grammalab.vercel.app/, http://localhost:5173/', 'production'),
    ).toEqual(['https://grammalab.vercel.app', 'http://localhost:5173']);

    expect(parseCorsOrigins('*', 'production')).toEqual([]);
    expect(parseCorsOrigins('https://*.evil.com, *', 'production')).toEqual([]);
    expect(parseCorsOrigins(undefined, 'production')).toEqual([]);
    expect(parseCorsOrigins(undefined, 'development')).toEqual(['http://localhost:5173']);
  });

  it('CORS permite solo orígenes autorizados y rechaza no autorizados sin reflejar *', async () => {
    const allowed = await request(app.getHttpServer())
      .get('/api/test-security/cors-ok')
      .set('Origin', 'https://grammalab.vercel.app')
      .expect(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('https://grammalab.vercel.app');

    const denied = await request(app.getHttpServer())
      .get('/api/test-security/cors-ok')
      .set('Origin', 'https://evil.example.com')
      .expect(200);
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('PrismaExceptionFilter sanitiza errores conocidos y de validación sin filtrar detalles SQL/BD', async () => {
    const cases = [
      { path: 'p2002', status: 409, forbidden: 'email_key' },
      { path: 'p2025', status: 404, forbidden: 'grammars' },
      { path: 'p2003', status: 400, forbidden: 'grammar_id' },
      { path: 'p2023', status: 400, forbidden: 'column' },
      { path: 'p1001', status: 500, forbidden: 'postgresql://' },
      { path: 'validation', status: 400, forbidden: 'prisma.grammar.create' },
    ];

    for (const c of cases) {
      const res = await request(app.getHttpServer())
        .get(`/api/test-security/${c.path}`)
        .expect(c.status);

      expect(res.body.statusCode).toBe(c.status);
      expect(typeof res.body.message).toBe('string');
      expect(JSON.stringify(res.body)).not.toContain(c.forbidden);
    }
  });

  it('applySecurityHeaders endurece cabeceras HTTP en producción y omite HSTS fuera de producción', async () => {
    const res = await request(app.getHttpServer()).get('/api/test-security/cors-ok').expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['content-security-policy']).toBe("default-src 'none'; frame-ancestors 'none'");
    expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(res.headers['x-permitted-cross-domain-policies']).toBe('none');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['strict-transport-security']).toContain('max-age=63072000');

    const devHeaders: Record<string, string> = {};
    applySecurityHeaders(
      {
        setHeader(name, value) {
          devHeaders[name] = value;
        },
      },
      false,
    );
    expect(devHeaders['X-Content-Type-Options']).toBe('nosniff');
    expect(devHeaders['Strict-Transport-Security']).toBeUndefined();
  });
});
