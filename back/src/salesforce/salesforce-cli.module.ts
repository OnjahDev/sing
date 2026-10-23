import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SalesforceService } from './salesforce.service';

/**
 * Minimal context for the `task:*` CLI scripts: they only need `SalesforceService`.
 * Importing the full `SalesforceModule` would also boot `SfTaskCleanupService`, whose
 * `onApplicationBootstrap` hook crashes under `tsx` (no decorator metadata, so its
 * injected `PrismaService` is undefined) and would write to the database on start.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.local'],
    }),
  ],
  providers: [SalesforceService],
  exports: [SalesforceService],
})
export class SalesforceCliModule {}
