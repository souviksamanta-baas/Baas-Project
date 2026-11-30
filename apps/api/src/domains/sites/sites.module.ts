import { Module } from '@nestjs/common';

import { SupabaseService } from '../../supabase/supabase.service';
import { OrganizationSitesController, PublicSitesController } from './sites.controller';
import { SitesService } from './sites.service';

@Module({
  controllers: [OrganizationSitesController, PublicSitesController],
  providers: [SupabaseService, SitesService],
  exports: [SitesService],
})
export class SitesModule {}
