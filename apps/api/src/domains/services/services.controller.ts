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

class UpsertServiceOfferDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsString()
  @MinLength(1)
  name!: string;

  @IsOptional()
  @IsUUID()
  id?: string;

  @IsOptional()
  @IsString()
  category?: string | null;

  @IsOptional()
  @IsString()
  kind?: string;

  @IsOptional()
  @IsNumber()
  durationMinutes?: number | null;

  @IsOptional()
  @IsNumber()
  capacity?: number | null;

  @IsOptional()
  @IsNumber()
  bufferMinutes?: number;

  @IsOptional()
  @IsNumber()
  priceCents?: number;

  @IsOptional()
  @IsString()
  chargeMode?: string;

  @IsOptional()
  @IsString()
  unitLabel?: string | null;

  @IsOptional()
  @IsNumber()
  depositPercent?: number | null;

  @IsOptional()
  @IsNumber()
  travelSurchargeCents?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modalities?: string[];

  @IsOptional()
  @IsUUID()
  defaultProviderId?: string | null;

  @IsOptional()
  @IsString()
  defaultProviderName?: string | null;

  @IsOptional()
  @IsUUID()
  defaultResourceId?: string | null;

  @IsOptional()
  @IsString()
  defaultResourceName?: string | null;

  @IsOptional()
  @IsString()
  description?: string | null;

  @IsOptional()
  @IsString()
  clientNotes?: string | null;

  @IsOptional()
  @IsBoolean()
  isBookable?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

class UpsertServiceResourceDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsString()
  @MinLength(1)
  name!: string;

  @IsOptional()
  @IsUUID()
  id?: string;

  @IsOptional()
  @IsString()
  resourceType?: string;

  @IsOptional()
  @IsNumber()
  capacity?: number | null;

  @IsOptional()
  @IsString()
  hoursLabel?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

class CreateServiceBookingDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsString()
  scheduledDate!: string;

  @IsOptional()
  @IsUUID()
  offerId?: string | null;

  @IsOptional()
  @IsString()
  offerName?: string | null;

  @IsOptional()
  @IsString()
  clientName?: string | null;

  @IsOptional()
  @IsString()
  clientPhone?: string | null;

  @IsOptional()
  @IsUUID()
  providerId?: string | null;

  @IsOptional()
  @IsString()
  providerName?: string | null;

  @IsOptional()
  @IsUUID()
  resourceId?: string | null;

  @IsOptional()
  @IsString()
  resourceName?: string | null;

  @IsOptional()
  @IsString()
  kind?: string;

  @IsOptional()
  @IsString()
  partyLabel?: string | null;

  @IsOptional()
  @IsNumber()
  partyCount?: number | null;

  @IsOptional()
  @IsString()
  startTime?: string | null;

  @IsOptional()
  @IsString()
  endTime?: string | null;

  @IsOptional()
  @IsNumber()
  durationMinutes?: number | null;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  modality?: string | null;

  @IsOptional()
  @IsString()
  locationText?: string | null;

  @IsOptional()
  @IsNumber()
  priceCents?: number;

  @IsOptional()
  @IsNumber()
  repeatCount?: number;

  @IsOptional()
  @IsString()
  notes?: string | null;

  @IsOptional()
  @IsArray()
  history?: unknown[];

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

class UpdateServiceBookingDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  payStatus?: string;

  @IsOptional()
  @IsNumber()
  paidCents?: number;

  @IsOptional()
  @IsString()
  notes?: string | null;

  @IsOptional()
  @IsString()
  scheduledDate?: string;

  @IsOptional()
  @IsString()
  startTime?: string | null;

  @IsOptional()
  @IsString()
  endTime?: string | null;

  @IsOptional()
  @IsObject()
  historyEntry?: { at?: string; text: string } | null;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

class UpsertCommissionRunDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsString()
  periodStart!: string;

  @IsString()
  periodEnd!: string;

  @IsOptional()
  @IsUUID()
  id?: string;

  @IsOptional()
  @IsUUID()
  providerId?: string | null;

  @IsOptional()
  @IsString()
  providerName?: string | null;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsNumber()
  totalCents?: number;

  @IsOptional()
  @IsString()
  notes?: string | null;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

class UpdateCommissionRuleDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsNumber()
  percent!: number;

  @IsOptional()
  @IsUUID()
  providerId?: string | null;

  @IsOptional()
  @IsString()
  providerName?: string | null;

  @IsOptional()
  @IsString()
  base?: string;

  @IsOptional()
  @IsBoolean()
  excludeMaterials?: boolean;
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

  @Post('offers')
  @HttpCode(200)
  @ApiOperation({ summary: 'Create or update a service offer' })
  @ApiOkResponse({ description: 'Saved service offer.' })
  async upsertOffer(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Body() body: UpsertServiceOfferDto,
  ): Promise<ServiceOfferRecord> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      return await this.servicesService.upsertOffer({
        bufferMinutes: body.bufferMinutes,
        businessCenterId: body.businessCenterId,
        capacity: body.capacity,
        category: body.category,
        chargeMode: body.chargeMode,
        clientNotes: body.clientNotes,
        defaultProviderId: body.defaultProviderId,
        defaultProviderName: body.defaultProviderName,
        defaultResourceId: body.defaultResourceId,
        defaultResourceName: body.defaultResourceName,
        depositPercent: body.depositPercent,
        description: body.description,
        durationMinutes: body.durationMinutes,
        id: body.id,
        isActive: body.isActive,
        isBookable: body.isBookable,
        kind: body.kind as ServiceOfferRecord['kind'] | undefined,
        metadata: body.metadata,
        modalities: body.modalities,
        name: body.name,
        organizationId: body.organizationId,
        priceCents: body.priceCents,
        travelSurchargeCents: body.travelSurchargeCents,
        unitLabel: body.unitLabel,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo guardar el servicio.',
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

  @Post('resources')
  @HttpCode(200)
  @ApiOperation({ summary: 'Create or update a service resource/space' })
  @ApiOkResponse({ description: 'Saved service resource.' })
  async upsertResource(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Body() body: UpsertServiceResourceDto,
  ): Promise<ServiceResourceRecord> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      return await this.servicesService.upsertResource({
        businessCenterId: body.businessCenterId,
        capacity: body.capacity,
        hoursLabel: body.hoursLabel,
        id: body.id,
        isActive: body.isActive,
        metadata: body.metadata,
        name: body.name,
        organizationId: body.organizationId,
        resourceType: body.resourceType,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo guardar el espacio.',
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

  @Post('commission-runs')
  @HttpCode(200)
  @ApiOperation({ summary: 'Create or update a commission run' })
  @ApiOkResponse({ description: 'Saved commission run.' })
  async upsertCommissionRun(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Body() body: UpsertCommissionRunDto,
  ): Promise<ServiceCommissionRunRecord> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      return await this.servicesService.upsertCommissionRun({
        businessCenterId: body.businessCenterId,
        id: body.id,
        metadata: body.metadata,
        notes: body.notes,
        organizationId: body.organizationId,
        periodEnd: body.periodEnd,
        periodStart: body.periodStart,
        providerId: body.providerId,
        providerName: body.providerName,
        status: body.status as ServiceCommissionRunRecord['status'] | undefined,
        totalCents: body.totalCents,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo guardar la liquidación.',
      );
    }
  }

  @Post('commission-rules')
  @HttpCode(200)
  @ApiOperation({ summary: 'Create or update a commission rule for a provider' })
  @ApiOkResponse({ description: 'Saved commission rule.' })
  async updateCommissionRule(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Body() body: UpdateCommissionRuleDto,
  ): Promise<{ providerId: string; percent: number }> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      return await this.servicesService.updateCommissionRule({
        base: body.base,
        businessCenterId: body.businessCenterId,
        excludeMaterials: body.excludeMaterials,
        organizationId: body.organizationId,
        percent: body.percent,
        providerId: body.providerId,
        providerName: body.providerName,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo guardar la regla.',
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

  @Get('clients')
  @ApiOperation({ summary: 'List service clients created from reservations' })
  @ApiOkResponse({ description: 'Service clients with history.' })
  async listClients(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: OrgCenterQueryDto,
  ) {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.servicesService.listServiceClients({
        businessCenterId: query.businessCenterId,
        organizationId: query.organizationId,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar los clientes.',
      );
    }
  }

  @Post('bookings')
  @HttpCode(200)
  @ApiOperation({ summary: 'Create a service booking/reservation' })
  @ApiOkResponse({ description: 'Created booking.' })
  async createBooking(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Body() body: CreateServiceBookingDto,
  ): Promise<ServiceBookingRecord> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      return await this.servicesService.createBooking({
        businessCenterId: body.businessCenterId,
        clientName: body.clientName,
        clientPhone: body.clientPhone,
        durationMinutes: body.durationMinutes,
        endTime: body.endTime,
        history: body.history,
        kind: body.kind as ServiceOfferRecord['kind'] | undefined,
        locationText: body.locationText,
        metadata: body.metadata,
        modality: body.modality,
        notes: body.notes,
        offerId: body.offerId,
        offerName: body.offerName,
        organizationId: body.organizationId,
        partyCount: body.partyCount,
        partyLabel: body.partyLabel,
        priceCents: body.priceCents,
        providerId: body.providerId,
        providerName: body.providerName,
        repeatCount: body.repeatCount,
        resourceId: body.resourceId,
        resourceName: body.resourceName,
        scheduledDate: body.scheduledDate,
        startTime: body.startTime,
        status: body.status as ServiceBookingStatus | undefined,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo crear la reserva.',
      );
    }
  }

  @Patch('bookings/:id')
  @ApiOperation({ summary: 'Update a service booking status/payment/notes' })
  @ApiOkResponse({ description: 'Updated booking.' })
  async updateBooking(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('id') id: string,
    @Body() body: UpdateServiceBookingDto,
  ): Promise<ServiceBookingRecord> {
    await this.requireMembership(authorizationHeader, body.organizationId);
    try {
      return await this.servicesService.updateBooking({
        businessCenterId: body.businessCenterId,
        historyEntry: body.historyEntry,
        id,
        metadata: body.metadata,
        notes: body.notes,
        organizationId: body.organizationId,
        paidCents: body.paidCents,
        payStatus: body.payStatus,
        scheduledDate: body.scheduledDate,
        startTime: body.startTime,
        endTime: body.endTime,
        status: body.status as ServiceBookingStatus | undefined,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo actualizar la reserva.',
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
