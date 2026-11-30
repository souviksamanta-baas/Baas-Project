import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Ip,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { Public, SkipOrgMembership } from '../../auth/auth.decorators';
import { SitesService } from './sites.service';

@ApiTags('Organization sites')
@ApiBearerAuth('SupabaseAuth')
@SkipOrgMembership()
@Controller('organizations/:organizationId')
export class OrganizationSitesController {
  constructor(private readonly sitesService: SitesService) {}

  @Put('verticals')
  @ApiOperation({ summary: 'Replace the organization vertical set without rewriting feature flags' })
  replaceVerticals(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('organizationId') organizationId: string,
    @Body() body: { slugs?: string[] },
  ) {
    return this.sitesService.replaceVerticals({
      authorizationHeader,
      organizationId,
      slugs: body.slugs ?? [],
    });
  }

  @Get('site')
  @ApiOperation({ summary: 'Read the organization site editor document' })
  readSite(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('organizationId') organizationId: string,
  ) {
    return this.sitesService.readSite({ authorizationHeader, organizationId });
  }

  @Put('site')
  @ApiOperation({ summary: 'Save the site draft and claim the slug' })
  saveSite(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('organizationId') organizationId: string,
    @Body()
    body: {
      about?: string | null;
      arrivalNotes?: string | null;
      heroSummary?: string | null;
      heroTitle?: string | null;
      hiddenSections?: string[];
      policies?: string | null;
      slug?: string;
    },
  ) {
    return this.sitesService.saveSite({ ...body, authorizationHeader, organizationId });
  }

  @Put('site/redirect')
  @ApiOperation({ summary: 'Set external redirect mode' })
  setRedirect(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('organizationId') organizationId: string,
    @Body() body: { redirectUrl?: string | null },
  ) {
    return this.sitesService.setRedirect({
      authorizationHeader,
      organizationId,
      redirectUrl: body.redirectUrl ?? null,
    });
  }

  @Put('site/publish')
  @ApiOperation({ summary: 'Publish or unpublish. Rejected while public_site is false' })
  publish(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('organizationId') organizationId: string,
    @Body() body: { published?: boolean },
  ) {
    return this.sitesService.publish({
      authorizationHeader,
      organizationId,
      published: body.published !== false,
    });
  }

  @Post('site/preview')
  @HttpCode(200)
  @ApiOperation({ summary: 'Short-lived signed preview token' })
  preview(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('organizationId') organizationId: string,
  ) {
    return this.sitesService.previewUrl({ authorizationHeader, organizationId });
  }

  @Get('site/products')
  @ApiOperation({ summary: 'Products the owner can place on the public menu' })
  listProducts(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('organizationId') organizationId: string,
  ) {
    return this.sitesService.listSiteProducts({ authorizationHeader, organizationId });
  }

  @Put('site/products/:productId')
  @ApiOperation({ summary: 'Toggle whether a product appears on the public menu' })
  setProductVisibility(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('organizationId') organizationId: string,
    @Param('productId') productId: string,
    @Body() body: { showOnSite?: boolean },
  ) {
    return this.sitesService.setProductVisibility({
      authorizationHeader,
      organizationId,
      productId,
      showOnSite: body.showOnSite === true,
    });
  }

  @Get('site/stay')
  listStay(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('organizationId') organizationId: string,
  ) {
    return this.sitesService.listStayUnits({ authorizationHeader, organizationId });
  }

  @Post('site/stay')
  @HttpCode(200)
  saveStay(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('organizationId') organizationId: string,
    @Body()
    body: {
      amenities?: string[];
      capacity?: number;
      name: string;
      photoUrls?: string[];
      summary?: string | null;
    },
  ) {
    return this.sitesService.saveStayUnit({ ...body, authorizationHeader, organizationId });
  }

  @Put('site/stay/:id')
  updateStay(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('organizationId') organizationId: string,
    @Param('id') id: string,
    @Body()
    body: {
      amenities?: string[];
      capacity?: number;
      name: string;
      photoUrls?: string[];
      summary?: string | null;
    },
  ) {
    return this.sitesService.saveStayUnit({ ...body, authorizationHeader, id, organizationId });
  }

  @Delete('site/stay/:id')
  deleteStay(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('organizationId') organizationId: string,
    @Param('id') id: string,
  ) {
    return this.sitesService.deleteStayUnit({ authorizationHeader, id, organizationId });
  }

  @Post('site/domains')
  @HttpCode(200)
  startDomain(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('organizationId') organizationId: string,
    @Body() body: { hostname: string },
  ) {
    return this.sitesService.startDomain({
      authorizationHeader,
      hostname: body.hostname,
      organizationId,
    });
  }

  @Get('site/domains')
  domainStatus(
    @Headers('authorization') authorizationHeader: string | undefined,
    @Param('organizationId') organizationId: string,
  ) {
    return this.sitesService.domainStatus({ authorizationHeader, organizationId });
  }
}

@Public()
@ApiTags('Public sites')
@Controller('public/sites')
export class PublicSitesController {
  constructor(private readonly sitesService: SitesService) {}

  @Get('resolve')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'Resolve a public site document from the Host header or host query' })
  resolve(
    @Headers('x-forwarded-host') forwardedHost: string | undefined,
    @Headers('host') hostHeader: string | undefined,
    @Query('host') host: string | undefined,
    @Query('preview') preview: string | undefined,
  ) {
    return this.sitesService.resolvePublic({
      host: host || forwardedHost || hostHeader || '',
      previewToken: preview,
    });
  }

  @Post(':slug/inquiries')
  @HttpCode(200)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @ApiOperation({ summary: 'Create a contact and inbox item from the public site' })
  inquire(
    @Param('slug') slug: string,
    @Ip() ip: string,
    @Body()
    body: {
      date?: string;
      kind?: string;
      message?: string;
      name?: string;
      partySize?: number;
      phone?: string;
    },
  ) {
    return this.sitesService.createInquiry({
      date: body.date,
      ip: ip || 'unknown',
      kind: body.kind ?? '',
      message: body.message ?? '',
      name: body.name ?? '',
      partySize: body.partySize,
      phone: body.phone ?? '',
      slug,
    });
  }
}
