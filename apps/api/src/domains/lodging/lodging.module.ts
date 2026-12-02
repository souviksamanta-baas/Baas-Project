import { Module } from '@nestjs/common';

import { SupabaseService } from '../../supabase/supabase.service';
import { LodgingController } from './lodging.controller';
import { LodgingService } from './lodging.service';

@Module({
  controllers: [LodgingController],
  providers: [SupabaseService, LodgingService],
  exports: [LodgingService],
})
export class LodgingModule {}
