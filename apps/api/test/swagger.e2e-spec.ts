import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types.js';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { setupSwagger } from '../src/swagger.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

describe('Swagger (e2e)', () => {
    let app: INestApplication<App>;

    beforeEach(async () => {
        const moduleRef = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();
        app = moduleRef.createNestApplication({ logger: false });

        configureApp(app);
        setupSwagger(app);
        await app.init();
    });

    it('serves the OpenAPI document as JSON', async () => {
        const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
        expect(response.headers['content-type']).toMatch(/application\/json/);
        expect(response.body).toMatchObject({
            openapi: expect.stringMatching(/^3\./),
            info: {
                title: 'Document Portal API',
                version: '1.0',
            },
        });
    });

    it('documents every folders endpoint', async () => {
        const { body } = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
        expect(Object.keys(body.paths)).toEqual(
            expect.arrayContaining(['/api/folders', '/api/folders/{id}', '/api/health', '/api/health/ready'])
        );
        expect(Object.keys(body.paths['/api/folders/{id}'])).toEqual(
            expect.arrayContaining(['get', 'patch', 'delete'])
        );
    });

    it('documents every endpoint', async () => {
        const { body } = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
        expect(Object.keys(body.paths)).toEqual(
            expect.arrayContaining([
                '/api/folders',
                '/api/folders/{id}',
                '/api/health',
                '/api/health/ready',
                '/api/invitations',
                '/api/invitations/accept',
            ])
        );
    });

    it('serves the Swagger UI', async () => {
        const response = await request(app.getHttpServer()).get('/api/docs').expect(200);

        expect(response.text).toContain('swagger-ui');
    });

    afterEach(async () => {
        await app.close();
    });
});
