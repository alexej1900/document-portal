import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';
import { CLOCK, systemClock } from '../common/clock/clock.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
    controllers: [HealthController],
    providers: [HealthService, { provide: CLOCK, useValue: systemClock }],
    imports: [PrismaModule],
})
export class HealthModule {}
