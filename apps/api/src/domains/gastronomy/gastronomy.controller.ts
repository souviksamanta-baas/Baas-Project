import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID } from 'class-validator';

import {
  assertOrgMembership,
  resolveAuthUser,
} from '../../auth/request-auth.helper';
import { SupabaseService } from '../../supabase/supabase.service';
import {
  type GastroDishRecord,
  type GastroOrderRecord,
  type GastroReservationRecord,
  type GastroTabRecord,
  type GastroTableRecord,
  type GastroWaitlistRecord,
  GastronomyService,
} from './gastronomy.service';

class OrgCenterQueryDto {
  @IsUUID()
  organizationId!: string;

  @IsUUID()
  businessCenterId!: string;

  @IsOptional()
  @IsString()
  limit?: string;
}

class StatusFilterQueryDto extends OrgCenterQueryDto {
  @IsOptional()
  @IsString()
  statuses?: string;
}

class ListReservationsQueryDto extends StatusFilterQueryDto {
  @IsOptional()
  @IsString()
  fromDate?: string;

  @IsOptional()
  @IsString()
  toDate?: string;
}

@ApiTags('gastronomy')
@ApiBearerAuth('SupabaseAuth')
@Controller('gastronomy')
export class GastronomyController {
  constructor(
    private readonly gastronomyService: GastronomyService,
    private readonly supabaseService: SupabaseService,
  ) {}

  @Get('tables')
  @ApiOperation({ summary: 'List gastronomy tables for a business center' })
  @ApiOkResponse({ description: 'Floor tables.' })
  async listTables(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: OrgCenterQueryDto,
  ): Promise<GastroTableRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.gastronomyService.listTables({
        businessCenterId: query.businessCenterId,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar las mesas.',
      );
    }
  }

  @Get('reservations')
  @ApiOperation({ summary: 'List gastronomy reservations for a business center' })
  @ApiOkResponse({ description: 'Reservations.' })
  async listReservations(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: ListReservationsQueryDto,
  ): Promise<GastroReservationRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.gastronomyService.listReservations({
        businessCenterId: query.businessCenterId,
        fromDate: query.fromDate?.trim() || undefined,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
        statuses: parseCsv(query.statuses),
        toDate: query.toDate?.trim() || undefined,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar las reservas.',
      );
    }
  }

  @Get('waitlist')
  @ApiOperation({ summary: 'List gastronomy waitlist entries' })
  @ApiOkResponse({ description: 'Waitlist entries.' })
  async listWaitlist(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: StatusFilterQueryDto,
  ): Promise<GastroWaitlistRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.gastronomyService.listWaitlist({
        businessCenterId: query.businessCenterId,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
        statuses: parseCsv(query.statuses),
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo listar la lista de espera.',
      );
    }
  }

  @Get('dishes')
  @ApiOperation({ summary: 'List gastronomy dishes (carta)' })
  @ApiOkResponse({ description: 'Dishes.' })
  async listDishes(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: OrgCenterQueryDto,
  ): Promise<GastroDishRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.gastronomyService.listDishes({
        businessCenterId: query.businessCenterId,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar los platos.',
      );
    }
  }

  @Get('orders')
  @ApiOperation({ summary: 'List gastronomy orders' })
  @ApiOkResponse({ description: 'Orders.' })
  async listOrders(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: StatusFilterQueryDto,
  ): Promise<GastroOrderRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.gastronomyService.listOrders({
        businessCenterId: query.businessCenterId,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
        statuses: parseCsv(query.statuses),
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar los pedidos.',
      );
    }
  }

  @Get('tabs')
  @ApiOperation({ summary: 'List gastronomy tabs (cuentas)' })
  @ApiOkResponse({ description: 'Open/closed tabs.' })
  async listTabs(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Query() query: StatusFilterQueryDto,
  ): Promise<GastroTabRecord[]> {
    await this.requireMembership(authorizationHeader, query.organizationId);
    try {
      return await this.gastronomyService.listTabs({
        businessCenterId: query.businessCenterId,
        limit: parseLimit(query.limit),
        organizationId: query.organizationId,
        statuses: parseCsv(query.statuses),
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudieron listar las cuentas.',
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

function parseCsv(raw: string | undefined): string[] | undefined {
  if (!raw?.trim()) return undefined;
  const items = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return items.length ? items : undefined;
}
