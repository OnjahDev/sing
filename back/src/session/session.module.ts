import { Global, Module } from '@nestjs/common';
import { DatalakeSqlModule } from '../datalake-sql/datalake-sql.module';
import { RecoModule } from '../reco/reco.module';
import { SalesforceModule } from '../salesforce/salesforce.module';
import { SessionService } from './session.service';
import { SessionRecommenderService } from './session-recommender.service';
import { SessionSetupService } from './session-setup.service';
import { ExpoSessionQueryResolver } from './expo-session-query.resolver';
import { ExpoSessionMutationResolver } from './expo-session-mutation.resolver';
import { DatalakeSessionDiscoveryService } from './datalake-session-discovery.service';
import { DatalakeSessionDiscoveryQueryResolver } from './datalake-session-discovery-query.resolver';
import { SessionSfTaskSyncResolver } from './session-sf-task-sync.resolver';

@Global()
@Module({
  imports: [DatalakeSqlModule, RecoModule, SalesforceModule],
  providers: [
    SessionService,
    SessionRecommenderService,
    SessionSetupService,
    DatalakeSessionDiscoveryService,
    ExpoSessionQueryResolver,
    ExpoSessionMutationResolver,
    DatalakeSessionDiscoveryQueryResolver,
    SessionSfTaskSyncResolver,
  ],
  exports: [
    SessionService,
    SessionSetupService,
    DatalakeSessionDiscoveryService,
  ],
})
export class SessionModule {}
