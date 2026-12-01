import { Controller, Get } from '@nestjs/common';
import { HealthService } from './health.service.js';
import type { Health } from './health.types.js';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { HealthDto } from './dto/health.dto.js';
import { ReadinessDto } from './dto/readiness.dto.js';

@Controller()
@ApiTags('health')
export class HealthController {
    constructor(private readonly healthService: HealthService) {}

    @Get('health')
    @ApiOkResponse({ type: HealthDto })
    check(): Health {
        return this.healthService.check();
    }

    @Get('health/ready')
    @ApiOkResponse({ type: ReadinessDto })
    checkReadiness() {
        return this.healthService.checkReadiness();
    }
}
