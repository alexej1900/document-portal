import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
    ApiBadRequestResponse,
    ApiConflictResponse,
    ApiCreatedResponse,
    ApiNoContentResponse,
    ApiOperation,
    ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../common/dto/error-response.dto.js';
import { AcceptInvitationDto } from './dto/accept-invitation.dto.js';
import { CreateInvitationDto } from './dto/create-invitation.dto.js';
import { InvitationDto } from './dto/invitation.dto.js';
import { InvitationsService } from './invitations.service.js';

@Controller('invitations')
@ApiTags('invitations')
export class InvitationsController {
    constructor(private readonly invitationsService: InvitationsService) {}

    // TODO: @Roles('ADMIN')
    @Post()
    @ApiOperation({
        summary: 'Invite a user by email',
        description: 'Sends a one-time link that is valid for 72 hours',
    })
    @ApiCreatedResponse({ type: InvitationDto })
    @ApiBadRequestResponse({ type: ErrorResponseDto })
    @ApiConflictResponse({ type: ErrorResponseDto, description: 'The user has already set a password' })
    create(@Body() dto: CreateInvitationDto): Promise<InvitationDto> {
        return this.invitationsService.create(dto);
    }

    @Post('accept')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Set a password with an invitation token' })
    @ApiNoContentResponse({ description: 'Password set, the invitation is used' })
    @ApiBadRequestResponse({
        type: ErrorResponseDto,
        description: 'Invalid input, or the invitation is invalid or expired',
    })
    accept(@Body() dto: AcceptInvitationDto): Promise<void> {
        return this.invitationsService.accept(dto);
    }
}
