import { CreateFolderDto } from './create-folder.dto.js';
import { PartialType } from '@nestjs/swagger';

export class UpdateFolderDto extends PartialType(CreateFolderDto) {}
