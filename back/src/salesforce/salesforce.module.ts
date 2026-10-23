import { Module } from '@nestjs/common';
import { DatalakeSqlModule } from '../datalake-sql/datalake-sql.module';
import { SalesforceService } from './salesforce.service';
import { SfTaskAutoSyncService } from './sf-task-auto-sync.service';
import { SfTaskCleanupService } from './sf-task-cleanup.service';

@Module({
  imports: [DatalakeSqlModule],
  providers: [SalesforceService, SfTaskAutoSyncService, SfTaskCleanupService],
  exports: [SalesforceService, SfTaskAutoSyncService, SfTaskCleanupService],
})
export class SalesforceModule {}
