import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  // Global validation pipe — strips unknown properties & transforms types
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  // Global API prefix
  app.setGlobalPrefix('api/v1');

  // Enable CORS for local development
  app.enableCors();

  app.useGlobalFilters(new AllExceptionsFilter());

  // ─── Swagger ──────────────────────────────────────────────────────────────
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Goal Tracker API')
    .setDescription(
      'REST API for tracking personal goals and tasks. Authenticate via the Authorize button using a Bearer JWT obtained from POST /api/v1/auth/login.',
    )
    .setVersion('1.0')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      'JWT-auth',
    )
    .addTag('Auth', 'Register & login endpoints')
    .addTag('Users', 'User profile endpoints')
    .addTag('Tasks', 'CRUD for tasks (JWT protected)')
    .addTag('Goals', 'CRUD for goals (JWT protected)')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });
  // ──────────────────────────────────────────────────────────────────────────

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`Application running on http://localhost:${port}/api/v1`);
  console.log(`Swagger docs at http://localhost:${port}/docs`);
}

bootstrap();