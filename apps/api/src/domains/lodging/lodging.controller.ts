import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
} from 'class-validator';

import {
  assertOrgMembership,
  resolveAuthUser,
} from '../../auth/request-auth.helper';
import { SupabaseService } from '../../supabase/supabase.service';
import {
  type LodgingComplexRecord,
  type LodgingGuestRecord,
  type LodgingShareMode,
  type LodgingStayRecord,
  type LodgingStaySource,
  type LodgingStayStatus,
  type LodgingUnitRecord,
  LodgingService,
} from './lodging.service';

class OrgCenterQueryDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsOptional()
  @IsString()
  limit?: string;
}

class ListStaysQueryDto extends OrgCenterQueryDto {
  @IsOptional()
  @IsUUID()
  unitId?: string;

  @IsOptional()
  @IsString()
  fromDate?: string;

  @IsOptional()
  @IsString()
  toDate?: string;

  @IsOptional()
  @IsString()
  statuses?: string;
}

class CreateUnitDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsString()
  @MinLength(1)
  name!: string;

  @IsString()
  @MinLength(1)
  unitType!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  capacity?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  baseRateCents?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsObject()
  amenities?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  complexId?: string | null;
}

class UpdateUnitDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  unitType?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  capacity?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  baseRateCents?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsObject()
  amenities?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  complexId?: string | null;
}

class CreateComplexDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsString()
  @MinLength(1)
  name!: string;

  @IsOptional()
  @IsString()
  contactName?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsIn(['none', 'percent', 'fixed'])
  shareMode?: LodgingShareMode;

  @IsOptional()
  @IsNumber()
  @Min(0)
  shareValue?: number;

  @IsOptional()
  @IsBoolean()
  isOwned?: boolean;
}

class UpdateComplexDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsString()
  contactName?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsIn(['none', 'percent', 'fixed'])
  shareMode?: LodgingShareMode;

  @IsOptional()
  @IsNumber()
  @Min(0)
  shareValue?: number;
}

class UpdateStayFolioDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsOptional()
  @IsArray()
  charges?: Array<{ amount?: number; at?: string; id?: string; label?: string }>;

  @IsOptional()
  @IsArray()
  payments?: Array<{ amount?: number; at?: string; id?: string; label?: string }>;
}

class UpsertGuestDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsString()
  @MinLength(1)
  name!: string;

  @IsOptional()
  @IsUUID()
  contactId?: string | null;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  document?: string;

  @IsOptional()
  @IsString()
  prefs?: string;

  @IsOptional()
  @IsIn(['favorito', 'habitual', 'nuevo', 'observacion', 'inactivo', 'lista-negra'])
  reputation?: string;
}

class CreateStayDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsUUID()
  unitId!: string;

  @IsString()
  @MinLength(1)
  guestName!: string;

  @IsString()
  @MinLength(1)
  startDate!: string;

  @IsString()
  @MinLength(1)
  endDate!: string;

  @IsOptional()
  @IsUUID()
  contactId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  adults?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  kids?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  rateCentsPerNight?: number;

  @IsOptional()
  @IsIn(['confirmed', 'in_house', 'checked_out', 'cancelled', 'no_show'])
  status?: LodgingStayStatus;

  @IsOptional()
  @IsIn(['manual', 'booking', 'airbnb', 'other'])
  source?: LodgingStaySource;

  @IsOptional()
  @IsString()
  externalRef?: string | null;

  @IsOptional()
  @IsString()
  notes?: string | null;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

class UpdateStayDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsOptional()
  @IsUUID()
  unitId?: string;

  @IsOptional()
  @IsUUID()
  contactId?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(1)
  guestName?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  adults?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  kids?: number;

  @IsOptional()
  @IsString()
  @MinLength(1)
  startDate?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  endDate?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  rateCentsPerNight?: number;

  @IsOptional()
  @IsIn(['confirmed', 'in_house', 'checked_out', 'cancelled', 'no_show'])
  status?: LodgingStayStatus;

  @IsOptional()
  @IsIn(['manual', 'booking', 'airbnb', 'other'])
  source?: LodgingStaySource;

  @IsOptional()
  @IsString()
  externalRef?: string | null;

  @IsOptional()
  @IsString()
  notes?: string | null;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

@ApiTags('lodging')
@ApiBearerAuth('SupabaseAuth')
@Controller('lodging')
export class LodgingController {
  constructor(
    private readonly lodgingService: LodgingService,
    private readonly supabaseService: SupabaseService,
  ) {}

  @Get('complexes')
  @ApiOperation({ summary: 'List lodging complexes for a business center' })
  @ApiOkResponse({ description: 'Lodging complexes.' })
  async listComplexes(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: OrgCenterQueryDto,
  ): Promise<LodgingComplexRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.lodgingService.listComplexes({
        businessCenterId: query.businessCenterId,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar los complejos.',
      );
    }
  }

  @Post('complexes')
  @HttpCode(200)
  @ApiOperation({ summary: 'Create a lodging complex' })
  @ApiOkResponse({ description: 'Created lodging complex.' })
  async createComplex(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Body() body: CreateComplexDto,
  ): Promise<LodgingComplexRecord> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      return await this.lodgingService.createComplex({
        businessCenterId: body.businessCenterId,
        contactName: body.contactName,
        isOwned: body.isOwned,
        name: body.name,
        organizationId: body.organizationId,
        phone: body.phone,
        shareMode: body.shareMode,
        shareValue: body.shareValue,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo crear el complejo.',
      );
    }
  }

  @Patch('complexes/:complexId')
  @ApiOperation({ summary: 'Update a lodging complex' })
  @ApiOkResponse({ description: 'Updated lodging complex.' })
  async updateComplex(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('complexId') complexId: string,
    @Body() body: UpdateComplexDto,
  ): Promise<LodgingComplexRecord> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      return await this.lodgingService.updateComplex({
        businessCenterId: body.businessCenterId,
        complexId,
        contactName: body.contactName,
        name: body.name,
        organizationId: body.organizationId,
        phone: body.phone,
        shareMode: body.shareMode,
        shareValue: body.shareValue,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo actualizar el complejo.',
      );
    }
  }

  @Get('units')
  @ApiOperation({ summary: 'List lodging units for a business center' })
  @ApiOkResponse({ description: 'Lodging units.' })
  async listUnits(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: OrgCenterQueryDto,
  ): Promise<LodgingUnitRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.lodgingService.listUnits({
        businessCenterId: query.businessCenterId,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar las unidades.',
      );
    }
  }

  @Post('units')
  @HttpCode(200)
  @ApiOperation({ summary: 'Create a lodging unit' })
  @ApiOkResponse({ description: 'Created lodging unit.' })
  async createUnit(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Body() body: CreateUnitDto,
  ): Promise<LodgingUnitRecord> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      return await this.lodgingService.createUnit({
        amenities: body.amenities,
        baseRateCents: body.baseRateCents,
        businessCenterId: body.businessCenterId,
        capacity: body.capacity,
        complexId: body.complexId,
        isActive: body.isActive,
        name: body.name,
        organizationId: body.organizationId,
        unitType: body.unitType,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo crear la unidad.',
      );
    }
  }

  @Patch('units/:unitId')
  @ApiOperation({ summary: 'Update a lodging unit' })
  @ApiOkResponse({ description: 'Updated lodging unit.' })
  async updateUnit(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('unitId') unitId: string,
    @Body() body: UpdateUnitDto,
  ): Promise<LodgingUnitRecord> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      return await this.lodgingService.updateUnit({
        amenities: body.amenities,
        baseRateCents: body.baseRateCents,
        businessCenterId: body.businessCenterId,
        capacity: body.capacity,
        complexId: body.complexId,
        isActive: body.isActive,
        name: body.name,
        organizationId: body.organizationId,
        unitId,
        unitType: body.unitType,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo actualizar la unidad.',
      );
    }
  }

  @Get('guests')
  @ApiOperation({ summary: 'List lodging guests aggregated from stays and contacts' })
  @ApiOkResponse({ description: 'Lodging guests.' })
  async listGuests(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: OrgCenterQueryDto,
  ): Promise<LodgingGuestRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.lodgingService.listGuests({
        businessCenterId: query.businessCenterId,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar los huéspedes.',
      );
    }
  }

  @Post('guests')
  @HttpCode(200)
  @ApiOperation({ summary: 'Create or update a lodging guest profile' })
  @ApiOkResponse({ description: 'Saved lodging guest.' })
  async upsertGuest(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Body() body: UpsertGuestDto,
  ): Promise<LodgingGuestRecord> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      return await this.lodgingService.upsertGuest({
        businessCenterId: body.businessCenterId,
        contactId: body.contactId,
        document: body.document,
        email: body.email,
        name: body.name,
        organizationId: body.organizationId,
        phone: body.phone,
        prefs: body.prefs,
        reputation: body.reputation,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo guardar el huésped.',
      );
    }
  }

  @Get('stays')
  @ApiOperation({ summary: 'List lodging stays for a business center' })
  @ApiOkResponse({ description: 'Lodging stays.' })
  async listStays(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: ListStaysQueryDto,
  ): Promise<LodgingStayRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.lodgingService.listStays({
        businessCenterId: query.businessCenterId,
        fromDate: query.fromDate?.trim() || undefined,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
        statuses: parseStayStatuses(query.statuses),
        toDate: query.toDate?.trim() || undefined,
        unitId: query.unitId,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar las estadías.',
      );
    }
  }

  @Post('stays')
  @HttpCode(200)
  @ApiOperation({ summary: 'Create a lodging stay' })
  @ApiOkResponse({ description: 'Created lodging stay.' })
  async createStay(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Body() body: CreateStayDto,
  ): Promise<LodgingStayRecord> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      return await this.lodgingService.createStay({
        adults: body.adults,
        businessCenterId: body.businessCenterId,
        contactId: body.contactId,
        endDate: body.endDate,
        externalRef: body.externalRef,
        guestName: body.guestName,
        kids: body.kids,
        metadata: body.metadata,
        notes: body.notes,
        organizationId: body.organizationId,
        rateCentsPerNight: body.rateCentsPerNight,
        source: body.source,
        startDate: body.startDate,
        status: body.status,
        unitId: body.unitId,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo crear la estadía.',
      );
    }
  }

  @Patch('stays/:stayId/folio')
  @ApiOperation({ summary: 'Update lodging stay folio charges and payments' })
  @ApiOkResponse({ description: 'Updated lodging stay with folio.' })
  async updateStayFolio(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('stayId') stayId: string,
    @Body() body: UpdateStayFolioDto,
  ): Promise<LodgingStayRecord> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      return await this.lodgingService.updateStayFolio({
        businessCenterId: body.businessCenterId,
        charges: body.charges,
        organizationId: body.organizationId,
        payments: body.payments,
        stayId,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo guardar la cuenta.',
      );
    }
  }

  @Patch('stays/:stayId')
  @ApiOperation({ summary: 'Update a lodging stay' })
  @ApiOkResponse({ description: 'Updated lodging stay.' })
  async updateStay(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('stayId') stayId: string,
    @Body() body: UpdateStayDto,
  ): Promise<LodgingStayRecord> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      return await this.lodgingService.updateStay({
        adults: body.adults,
        businessCenterId: body.businessCenterId,
        contactId: body.contactId,
        endDate: body.endDate,
        externalRef: body.externalRef,
        guestName: body.guestName,
        kids: body.kids,
        metadata: body.metadata,
        notes: body.notes,
        organizationId: body.organizationId,
        rateCentsPerNight: body.rateCentsPerNight,
        source: body.source,
        startDate: body.startDate,
        status: body.status,
        stayId,
        unitId: body.unitId,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo actualizar la estadía.',
      );
    }
  }

  private async requireMembership(
    authorizationHeader: string | undefined,
    organizationId: string,
  ): Promise<string> {
    let userId: string;
    try {
      const user = await resolveAuthUser(this.supabaseService, authorizationHeader);
      userId = user.id;
    } catch {
      throw new UnauthorizedException('Invalid bearer token');
    }

    await assertOrgMembership({
      organizationId,
      supabaseService: this.supabaseService,
      userId,
    });
    return userId;
  }
}

function parseLimit(raw: string | undefined): number | undefined {
  if (!raw?.trim()) return undefined;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) {
    throw new BadRequestException('limit debe ser un entero positivo.');
  }
  return Math.min(value, 500);
}

function parseStayStatuses(raw: string | undefined): LodgingStayStatus[] | undefined {
  if (!raw?.trim()) return undefined;
  const allowed = new Set<LodgingStayStatus>([
    'confirmed',
    'in_house',
    'checked_out',
    'cancelled',
    'no_show',
  ]);
  const statuses = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean) as LodgingStayStatus[];
  for (const status of statuses) {
    if (!allowed.has(status)) {
      throw new BadRequestException(`Estado de estadía inválido: ${status}`);
    }
  }
  return statuses.length ? statuses : undefined;
}
