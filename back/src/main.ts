import { NestFactory } from '@nestjs/core';
import type { Express } from 'express';
import { json } from 'express';
import { toNodeHandler } from 'better-auth/node';
import { AppModule } from './app.module';
import { auth } from './auth';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const http = app.getHttpAdapter().getInstance() as Express;

  // Express 5 / path-to-regexp v6 : plus de `*` seul — nommer le segment catch-all.
  http.all('/api/auth/{*path}', toNodeHandler(auth));
  http.use('/graphql', json({ limit: '2mb' }));
  // bodyParser global désactivé : on active le JSON pour les routes REST internes
  // (webhook moteur → back), comme pour /graphql.
  http.use('/api/internal', json({ limit: '1mb' }));

  const isProd = process.env.NODE_ENV === 'production';
  const prodOrigins = process.env.FRONTEND_URL?.includes(',')
    ? process.env.FRONTEND_URL.split(',').map((s) => s.trim())
    : [process.env.FRONTEND_URL ?? 'http://localhost:5173'];

  app.enableCors({
    // En dev : refléter l’Origin du navigateur (localhost, 127.0.0.1, IP LAN, autre port Vite…)
    // pour éviter « Failed to fetch » (préflight CORS) dès que l’URL du front ≠ FRONTEND_URL.
    origin: isProd ? prodOrigins : true,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'Accept',
      'Origin',
    ],
  });

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);
}

void bootstrap();
