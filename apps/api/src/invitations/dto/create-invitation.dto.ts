import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, MaxLength } from 'class-validator';
import { Role } from '../../generated/prisma/enums.js';

export class CreateInvitationDto {
    /** Email is stored in lower case */
    @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
    @IsEmail()
    @MaxLength(254)
    email!: string;

    @IsEnum(Role)
    role!: Role;
}
