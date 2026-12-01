import type { FolderType } from '../../generated/prisma/client.js';

export class FolderDto {
    id!: string;
    name!: string;
    description!: string | null;
    type!: FolderType;
    createdAt!: Date;
    updatedAt!: Date;
}
