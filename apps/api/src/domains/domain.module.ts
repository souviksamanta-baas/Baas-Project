import { Module } from '@nestjs/common';

import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { AiModule } from './ai/ai.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { ArcaModule } from './arca/arca.module';
import { BillingModule } from './billing/billing.module';
import { CashModule } from './cash/cash.module';
import { ConversationsModule } from './conversations/conversations.module';
import { CustomersModule } from './customers/customers.module';
import { FacebookModule } from './facebook/facebook.module';
import { GastronomyModule } from './gastronomy/gastronomy.module';
import { InventoryModule } from './inventory/inventory.module';
import { LodgingModule } from './lodging/lodging.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { ServicesModule } from './services/services.module';
import { SitesModule } from './sites/sites.module';
import { TasksModule } from './tasks/tasks.module';
import { InstagramModule } from './instagram/instagram.module';
import { WhatsAppModule } from './whatsapp/whatsapp.module';

@Module({
  imports: [
    AdminModule,
    AuthModule,
    OrganizationsModule,
    SitesModule,
    CustomersModule,
    ConversationsModule,
    TasksModule,
    NotificationsModule,
    InventoryModule,
    AiModule,
    WhatsAppModule,
    InstagramModule,
    FacebookModule,
    ArcaModule,
    BillingModule,
    CashModule,
    AppointmentsModule,
    ServicesModule,
    LodgingModule,
    GastronomyModule,
  ],
  exports: [
    AdminModule,
    AuthModule,
    OrganizationsModule,
    SitesModule,
    CustomersModule,
    ConversationsModule,
    TasksModule,
    NotificationsModule,
    InventoryModule,
    AiModule,
    WhatsAppModule,
    InstagramModule,
    FacebookModule,
    ArcaModule,
    BillingModule,
    CashModule,
    AppointmentsModule,
    ServicesModule,
    LodgingModule,
    GastronomyModule,
  ],
})
export class DomainModule {}
