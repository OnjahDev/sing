import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthScopeModule } from '../auth-scope/auth-scope.module';
import { SalesforceModule } from '../salesforce/salesforce.module';
import { RecoImportService } from './reco-import.service';
import { RecoJobConfig } from './reco-job.config';
import { RecoJobService } from './reco-job.service';
import { RecoTriggerService } from './reco-trigger.service';
import { RecoCronService } from './reco-cron.service';
import { RecoWebhookController } from './reco-webhook.controller';
import { RecoDownloadController } from './reco-download.controller';
import { RecoQueryResolver } from './reco-query.resolver';
import { RecoMutationResolver } from './reco-mutation.resolver';

/**
 * Module du moteur de recommandation : déclenchement (cron / admin), suivi des jobs,
 * webhook de fin, import des CSV produits, et exposition GraphQL/REST.
 * (Construit par incréments — voir #17.)
 */
@Module({
  imports: [PrismaModule, AuthScopeModule, SalesforceModule],
  controllers: [RecoWebhookController, RecoDownloadController],
  providers: [
    RecoImportService,
    RecoJobConfig,
    RecoJobService,
    RecoTriggerService,
    RecoCronService,
    RecoQueryResolver,
    RecoMutationResolver,
  ],
  exports: [
    RecoImportService,
    RecoJobConfig,
    RecoTriggerService,
    RecoJobService,
  ],
})
export class RecoModule {}
