import { IsString, IsNotEmpty, IsOptional, IsBoolean } from 'class-validator';

export class SignDocumentDto {
    @IsString()
    @IsNotEmpty()
    signatureData: string; // Base64 signature from canvas

    @IsString()
    @IsNotEmpty()
    signerName: string;

    @IsString()
    @IsOptional()
    signerIp?: string;
}

export class ConfigureProviderDto {
    @IsString()
    @IsNotEmpty()
    provider: 'docusign' | 'yousign' | 'universign';

    @IsString()
    @IsNotEmpty()
    apiKey: string;

    @IsString()
    @IsOptional()
    apiSecret?: string;

    @IsBoolean()
    @IsOptional()
    sandbox?: boolean;

    @IsBoolean()
    @IsOptional()
    isDefault?: boolean;
}

export class UpdateProviderDto {
    @IsBoolean()
    @IsOptional()
    isActive?: boolean;

    @IsBoolean()
    @IsOptional()
    isDefault?: boolean;

    @IsString()
    @IsOptional()
    apiKey?: string;

    @IsString()
    @IsOptional()
    apiSecret?: string;

    @IsBoolean()
    @IsOptional()
    sandbox?: boolean;
}
