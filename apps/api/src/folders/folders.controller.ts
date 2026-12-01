import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { FoldersService } from './folders.service.js';
import { Folder } from '../generated/prisma/client.js';
import { UpdateFolderDto } from './dto/update-folder.dto.js';
import { CreateFolderDto } from './dto/create-folder.dto.js';
import {
    ApiBadRequestResponse,
    ApiCreatedResponse,
    ApiNoContentResponse,
    ApiNotFoundResponse,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
} from '@nestjs/swagger';
import { FolderDto } from './dto/folder.dto.js';
import { ErrorResponseDto } from '../common/dto/error-response.dto.js';

@Controller('folders')
@ApiTags('folders')
export class FoldersController {
    constructor(private readonly foldersService: FoldersService) {}

    @Get()
    @ApiOperation({ summary: 'Get all folders ordered by createdAt desc' })
    @ApiOkResponse({ type: [FolderDto] })
    getAll(): Promise<Folder[]> {
        return this.foldersService.findAll();
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get a folder by id' })
    @ApiOkResponse({ type: FolderDto })
    @ApiNotFoundResponse({ type: ErrorResponseDto })
    @ApiBadRequestResponse({ type: ErrorResponseDto })
    getFolderById(@Param('id', new ParseUUIDPipe({ version: '7' })) id: string): Promise<Folder> {
        return this.foldersService.findOne(id);
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Update a folder with new data' })
    @ApiOkResponse({ type: FolderDto })
    @ApiNotFoundResponse({ type: ErrorResponseDto })
    @ApiBadRequestResponse({ type: ErrorResponseDto })
    updateFolder(
        @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
        @Body() data: UpdateFolderDto
    ): Promise<Folder> {
        return this.foldersService.update(id, data);
    }

    @Delete(':id')
    @ApiOperation({
        summary: 'Delete a folder by ID',
        description: 'Deletes the folder along with its file and access entries',
    })
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiNotFoundResponse({ type: ErrorResponseDto })
    @ApiNoContentResponse({ description: 'Folder deleted successfully' })
    @ApiBadRequestResponse({ type: ErrorResponseDto })
    deleteFolder(@Param('id', new ParseUUIDPipe({ version: '7' })) id: string): Promise<void> {
        return this.foldersService.remove(id);
    }

    @Post()
    @ApiOperation({ summary: 'Create a folder' })
    @ApiCreatedResponse({ type: FolderDto })
    @ApiBadRequestResponse({ type: ErrorResponseDto })
    createFolder(@Body() data: CreateFolderDto): Promise<Folder> {
        return this.foldersService.create(data);
    }
}
