import { Module } from '@nestjs/common';
import { AppSettingsModule } from '../app-settings/app-settings.module';
import { MistralModule } from '../mistral/mistral.module';
import { LlmService } from './llm.service';

@Module({
  imports: [MistralModule, AppSettingsModule],
  providers: [LlmService],
  exports: [LlmService],
})
export class LlmModule {}
