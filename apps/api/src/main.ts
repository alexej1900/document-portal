import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { ConfigService } from '@nestjs/config';
import type { Env } from './config/env.schema.js';
import { setupSwagger } from './swagger.js';

async function bootstrap() {
    const app = await NestFactory.create(AppModule);

    configureApp(app);

    const config = app.get(ConfigService<Env, true>);
    if (config.get('NODE_ENV', { infer: true }) !== 'production') setupSwagger(app);

    await app.listen(config.get('PORT', { infer: true }));
}
await bootstrap();
