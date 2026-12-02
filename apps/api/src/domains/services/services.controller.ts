import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsArray,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';

import {
  assertOrgMembership,
  resolveAuthUser,
} from '../../auth/request-auth.helper';
import { SupabaseService } from '../../supabase/supabase.service';
import {
  type SellQuoteSource,
  type ServiceBookingRecord,
  type ServiceBookingStatus,
  type ServiceCommissionRunRecord,
  type ServiceOfferRecord,
  type ServiceProviderRecord,
  type ServiceResourceRecord,
  type SellQuoteRecord,
  ServicesService,
} from './services.service';

class OrgCenterQueryDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsOptional()
  @IsString()
  limit?: string;
}

class ListBookingsQueryDto extends OrgCenterQueryDto {
  @IsOptional()
  @IsString()
  fromDate?: string;

  @IsOptional()
  @IsString()
  toDate?: string;

  @IsOptional()
  @IsUUID()
  providerId?: string;

  @IsOptional()
  @IsString()
  statuses?: string;
}

class CreateSellQuoteDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsIn([
    'pos',
    'service_booking',
    'service_commission',
    'lodging_stay',
    'gastro_tab',
    'gastro_order',
    'manual',
  ])
  source!: SellQuoteSource;

  @IsOptional()
  @IsString()
  @MinLength(1)
  sourceId?: string | null;

  @IsOptional()
  @IsObject()
  draft?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  status?: string;
}

class UpsertServiceProviderDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsString()
  @MinLength(1)
  displayName!: string;

  @IsOptional()
  @IsUUID()
  id?: string;

  @IsOptional()
  @IsString()
  roleLabel?: string | null;

  @IsOptional()
  @IsString()
  email?: string | null;

  @IsOptional()
  @IsString()
  phone?: string | null;

  @IsOptional()
  @IsIn(['self', 'center', 'organization'])
  accessScope?: string;

  @IsOptional()
  @IsNumber()
  commissionPercent?: number | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modalities?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  days?: string[];

  @IsOptional()
  @IsString()
  from?: string;

  @IsOptional()
  @IsString()
  to?: string;

  @IsOptional()
  @IsString()
  serviceName?: string | null;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

class ListSellQuotesQueryDto extends OrgCenterQueryDto {
  @IsOptional()
  @IsIn([
    'pos',
    'service_booking',
    'service_commission',
    'lodging_stay',
    'gastro_tab',
    'gastro_order',
    'manual',
  ])
  source?: SellQuoteSource;

  @IsOptional()
  @IsString()
  sourceId?: string;
}

@ApiTags('services')
@ApiBearerAuth('SupabaseAuth')
@Controller('services')
export class ServicesController {
  constructor(
    private readonly servicesService: ServicesService,
    private readonly supabaseService: SupabaseService,
  ) {}

  @Get('offers')
  @ApiOperation({ summary: 'List service offers for a business center' })
  @ApiOkResponse({ description: 'Service offers.' })
  async listOffers(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: OrgCenterQueryDto,
  ): Promise<ServiceOfferRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.servicesService.listOffers({
        businessCenterId: query.businessCenterId,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar las ofertas.',
      );
    }
  }

  @Get('providers')
  @ApiOperation({ summary: 'List service providers for a business center' })
  @ApiOkResponse({ description: 'Service providers.' })
  async listProviders(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: OrgCenterQueryDto,
  ): Promise<ServiceProviderRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.servicesService.listProviders({
        businessCenterId: query.businessCenterId,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar los proveedores.',
      );
    }
  }

  @Post('providers')
  @HttpCode(200)
  @ApiOperation({ summary: 'Create or update a service team member' })
  @ApiOkResponse({ description: 'Saved service provider.' })
  async upsertProvider(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Body() body: UpsertServiceProviderDto,
  ): Promise<ServiceProviderRecord> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      const metadata = {
        ...(body.metadata && typeof body.metadata === 'object' ? body.metadata : {}),
      };
      if (body.phone?.trim()) {
        metadata.phone = body.phone.trim();
      }
      return await this.servicesService.upsertProvider({
        accessScope: body.accessScope,
        businessCenterId: body.businessCenterId,
        commissionPercent: body.commissionPercent,
        days: body.days,
        displayName: body.displayName,
        email: body.email,
        from: body.from,
        id: body.id,
        metadata,
        modalities: body.modalities,
        organizationId: body.organizationId,
        roleLabel: body.roleLabel,
        serviceName: body.serviceName,
        to: body.to,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo guardar la persona.',
      );
    }
  }

  @Get('resources')
  @ApiOperation({ summary: 'List service resources (espacios) for a business center' })
  @ApiOkResponse({ description: 'Service resources.' })
  async listResources(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: OrgCenterQueryDto,
  ): Promise<ServiceResourceRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.servicesService.listResources({
        businessCenterId: query.businessCenterId,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar los espacios.',
      );
    }
  }

  @Get('commission-runs')
  @ApiOperation({ summary: 'List service commission runs (liquidaciones)' })
  @ApiOkResponse({ description: 'Service commission runs.' })
  async listCommissionRuns(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: OrgCenterQueryDto,
  ): Promise<ServiceCommissionRunRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.servicesService.listCommissionRuns({
        businessCenterId: query.businessCenterId,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error
          ? error.message
          : 'No se pudieron listar las liquidaciones.',
      );
    }
  }

  @Get('bookings')
  @ApiOperation({ summary: 'List service bookings for a business center' })
  @ApiOkResponse({ description: 'Service bookings.' })
  async listBookings(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: ListBookingsQueryDto,
  ): Promise<ServiceBookingRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    const statuses = parseStatuses(query.statuses);
    try {
      return await this.servicesService.listBookings({
        businessCenterId: query.businessCenterId,
        fromDate: query.fromDate?.trim() || undefined,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
        providerId: query.providerId,
        statuses,
        toDate: query.toDate?.trim() || undefined,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar las reservas.',
      );
    }
  }

  @Get('quotes')
  @ApiOperation({ summary: 'List sell quotes (presupuestos) with source filters' })
  @ApiOkResponse({ description: 'Sell quotes including source/source_id.' })
  async listQuotes(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: ListSellQuotesQueryDto,
  ): Promise<SellQuoteRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.servicesService.listSellQuotes({
        businessCenterId: query.businessCenterId,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
        source: query.source,
        sourceId: query.sourceId?.trim() || undefined,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar los presupuestos.',
      );
    }
  }

  @Post('quotes')
  @HttpCode(200)
  @ApiOperation({ summary: 'Create a sell quote tagged with hospitality/services source' })
  @ApiOkResponse({ description: 'Created sell quote.' })
  async createQuote(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Body() body: CreateSellQuoteDto,
  ): Promise<SellQuoteRecord> {
    const userId = await this.requireMembership(
      authorizationHeader,
      body.organizationId,
    );
    try {
      return await this.servicesService.createSellQuote({
        businessCenterId: body.businessCenterId,
        createdBy: userId,
        draft: body.draft,
        organizationId: body.organizationId,
        source: body.source,
        sourceId: body.sourceId ?? null,
        status: body.status,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo crear el presupuesto.',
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

function parseStatuses(raw: string | undefined): ServiceBookingStatus[] | undefined {
  if (!raw?.trim()) return undefined;
  const allowed = new Set<ServiceBookingStatus>([
    'confirmed',
    'in_progress',
    'completed',
    'cancelled',
    'no_show',
  ]);
  const statuses = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean) as ServiceBookingStatus[];
  for (const status of statuses) {
    if (!allowed.has(status)) {
      throw new BadRequestException(`Estado de reserva inválido: ${status}`);
    }
  }
  return statuses.length ? statuses : undefined;
}
