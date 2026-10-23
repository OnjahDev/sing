import { Module } from '@nestjs/common';
import { PowerbiController } from './powerbi.controller';
import { PowerbiDebugController } from './powerbi-debug.controller';
import { PowerbiService } from './powerbi.service';

@Module({
  controllers: [PowerbiController, PowerbiDebugController],
  providers: [PowerbiService],
})
export class PowerbiModule {}
