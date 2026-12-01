import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { SwaggerModule } from '@nestjs/swagger';
import { config } from './swagger.js';
import { writeFile } from 'node:fs/promises';

const app = await NestFactory.create(AppModule, { preview: true, logger: false });
configureApp(app);
const document = SwaggerModule.createDocument(app, config);
await writeFile('openapi.json', JSON.stringify(document, null, 2));
await app.close();
