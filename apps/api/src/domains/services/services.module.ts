import { Module } from '@nestjs/common';

import { SupabaseService } from '../../supabase/supabase.service';
import { ServicesController } from './services.controller';
import { ServicesService } from './services.service';

@Module({
  controllers: [ServicesController],
  providers: [SupabaseService, ServicesService],
  exports: [ServicesService],
})
export class ServicesModule {}
