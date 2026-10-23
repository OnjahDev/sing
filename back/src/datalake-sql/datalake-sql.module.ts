import { Module } from '@nestjs/common';
import { DatalakeSqlService } from './datalake-sql.service';

@Module({
  providers: [DatalakeSqlService],
  exports: [DatalakeSqlService],
})
export class DatalakeSqlModule {}
