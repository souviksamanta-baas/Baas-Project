import { Module } from '@nestjs/common';

import { SupabaseService } from '../../supabase/supabase.service';
import { AppointmentsModule } from '../appointments/appointments.module';
import { CashModule } from '../cash/cash.module';
import { InventoryModule } from '../inventory/inventory.module';
import { LodgingModule } from '../lodging/lodging.module';
import { ServicesModule } from '../services/services.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { TasksModule } from '../tasks/tasks.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { AiController } from './ai.controller';
import { CopiActionService } from './copi-action.service';
import { CopiHospitalityService } from './copi-hospitality.service';
import { CopiLlmPhraserService } from './copi-llm-phraser.service';
import { CopiLlmToolSelectorService } from './copi-llm-tool-selector.service';
import { CopiLlmTurnPlannerService } from './copi-llm-turn-planner.service';
import { CopiOrchestratorService } from './copi-orchestrator.service';
import { CopiPolicyService } from './copi-policy.service';
import { CopiReportsService } from './copi-reports.service';
import { CopiSessionService } from './copi-session.service';
import { CopiToolRegistry } from './copi-tool-registry';
import { CopiVisionService } from './copi-vision.service';
import { CopiVoiceService } from './copi-voice.service';
import { OpenAiAdminClient } from './openai-admin.client';
import { OrganizationLlmCredentialsService } from './organization-llm-credentials.service';
import { OwnerCopilotService } from './owner-copilot.service';
import { SalesAiService } from './sales-ai.service';

@Module({
  imports: [
    InventoryModule,
    LodgingModule,
    ServicesModule,
    TasksModule,
    WhatsAppModule,
    AppointmentsModule,
    NotificationsModule,
    CashModule,
  ],
  controllers: [AiController],
  providers: [
    SupabaseService,
    OpenAiAdminClient,
    OrganizationLlmCredentialsService,
    CopiPolicyService,
    CopiToolRegistry,
    CopiLlmToolSelectorService,
    CopiLlmPhraserService,
    CopiLlmTurnPlannerService,
    CopiSessionService,
    CopiHospitalityService,
    CopiActionService,
    CopiVoiceService,
    CopiVisionService,
    CopiReportsService,
    CopiOrchestratorService,
    OwnerCopilotService,
    SalesAiService,
  ],
  exports: [OwnerCopilotService, SalesAiService, OrganizationLlmCredentialsService],
})
export class AiModule {}
