import {
  IsString,
  IsNotEmpty,
  IsEmail,
  IsOptional,
  IsNumber,
  IsObject,
  IsDateString,
} from "class-validator";

export class CreateLeadDto {
  @IsString()
  @IsNotEmpty()
  contactName: string;

  @IsString()
  @IsNotEmpty()
  company: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsNumber()
  @IsOptional()
  value?: number;

  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  source?: string;

  @IsString()
  @IsOptional()
  @IsString()
  @IsOptional()
  campaignId?: string;

  @IsObject()
  @IsOptional()
  customFields?: Record<string, any>;

  @IsString()
  @IsOptional()
  workspaceId?: string;

  // Champs Rapport d'Entretien
  @IsString()
  @IsOptional()
  interviewedBy?: string;

  @IsString()
  @IsOptional()
  interviewDate?: string;

  @IsString()
  @IsOptional()
  rejectionReason?: string;

  @IsString()
  @IsOptional()
  rejectionComment?: string;

  @IsString()
  @IsOptional()
  qualifications?: string;

  @IsString()
  @IsOptional()
  currentClients?: string;

  @IsString()
  @IsOptional()
  subcontracting?: string;

  @IsString()
  @IsOptional()
  companySeniority?: string;

  @IsString()
  @IsOptional()
  workType?: string;

  @IsString()
  @IsOptional()
  materialSuppliers?: string;

  @IsString()
  @IsOptional()
  emergencyInterventions?: string;

  @IsString()
  @IsOptional()
  rates?: string;

  @IsString()
  @IsOptional()
  avgLeadTime?: string;

  @IsString()
  @IsOptional()
  afterSalesTime?: string;

  @IsString()
  @IsOptional()
  experienceTime?: string;

  @IsNumber()
  @IsOptional()
  noteET?: number;

  @IsString()
  @IsOptional()
  recruiterFeeling?: string;

  @IsString()
  @IsOptional()
  expressionCapacity?: string;

  @IsString()
  @IsOptional()
  dynamism?: string;

  @IsString()
  @IsOptional()
  motivation?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  siren?: string;

  @IsOptional()
  @IsString()
  siret?: string;

  @IsOptional()
  @IsString()
  urssafSecurityCode?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  postalCode?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  interviewNotes?: string;

  @IsOptional()
  @IsString()
  trainingStatus?: string;

  @IsOptional()
  @IsDateString()
  trainingDate?: string;

  @IsOptional()
  @IsString()
  trainingTrainerId?: string;

  @IsOptional()
  @IsString()
  trainingDuration?: string;

  // Nouveaux champs SQL (Sirene/Google/RGE)
  @IsOptional()
  @IsString()
  manager?: string;

  @IsOptional()
  @IsString()
  activite?: string;

  @IsOptional()
  @IsString()
  siteWeb?: string;

  @IsOptional()
  @IsString()
  territoire?: string;

  @IsOptional()
  @IsString()
  codeNafApe?: string;

  @IsOptional()
  @IsString()
  dateCreationSirene?: string;

  @IsOptional()
  @IsString()
  categorieEntreprise?: string;

  @IsOptional()
  @IsString()
  gerant?: string;

  @IsOptional()
  @IsString()
  noteGoogle?: string;

  @IsOptional()
  @IsString()
  nombreAvis?: string;

  @IsOptional()
  @IsString()
  lienGoogleMaps?: string;

  @IsOptional()
  @IsString()
  statutRge?: string;

  @IsOptional()
  @IsString()
  typeQualification?: string;

  @IsOptional()
  @IsString()
  qualiteArtisanale?: string;

  @IsOptional()
  @IsString()
  conventionsCollectives?: string;

  @IsOptional()
  @IsNumber()
  score?: number;

  @IsOptional()
  @IsString()
  enrichmentStatus?: string;
}
