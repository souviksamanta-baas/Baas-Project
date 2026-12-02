import { Module } from '@nestjs/common';

import { SupabaseService } from '../../supabase/supabase.service';
import { GastronomyController } from './gastronomy.controller';
import { GastronomyService } from './gastronomy.service';

@Module({
  controllers: [GastronomyController],
  providers: [SupabaseService, GastronomyService],
  exports: [GastronomyService],
})
export class GastronomyModule {}
