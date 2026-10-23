import { Module } from '@nestjs/common';
import { AppSettingService } from './app-setting.service';
import { PromptService } from './prompt.service';

@Module({
  providers: [AppSettingService, PromptService],
  exports: [AppSettingService, PromptService],
})
export class AppSettingsModule {}
