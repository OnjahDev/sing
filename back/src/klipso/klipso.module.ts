import { Module } from '@nestjs/common';
import { DatalakeSqlModule } from '../datalake-sql/datalake-sql.module';
import { PrismaModule } from '../prisma/prisma.module';
import { GaiaAuthService } from './gaia-auth.service';
import { GaiaClientService } from './gaia-client.service';
import { KlipsoBasketExportService } from './klipso-basket-export.service';
import { KlipsoExportLockService } from './klipso-export-lock.service';
import { KlipsoExportStateService } from './klipso-export-state.service';
import { KlipsoQuantityGuardService } from './klipso-quantity-guard.service';
import { KlipsoSessionService } from './klipso-session.service';

@Module({
  imports: [PrismaModule, DatalakeSqlModule],
  providers: [
    GaiaAuthService,
    GaiaClientService,
    KlipsoSessionService,
    KlipsoExportStateService,
    KlipsoExportLockService,
    KlipsoQuantityGuardService,
    KlipsoBasketExportService,
  ],
  exports: [
    KlipsoBasketExportService,
    KlipsoExportStateService,
    KlipsoQuantityGuardService,
    KlipsoSessionService,
  ],
})
export class KlipsoModule {}
