import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class AcceptInvitationDto {
    /** The token from the invitation link. */
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    token!: string;

    /** The maximum stops very long inputs from tying up the hasher. */
    @IsString()
    @MinLength(12)
    @MaxLength(128)
    password!: string;
}
