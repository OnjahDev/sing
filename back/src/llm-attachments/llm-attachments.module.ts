import { Module } from '@nestjs/common';
import { MistralModule } from '../mistral/mistral.module';
import { LlmAttachmentController } from './llm-attachment.controller';
import { LlmAttachmentService } from './llm-attachment.service';

@Module({
  imports: [MistralModule],
  controllers: [LlmAttachmentController],
  providers: [LlmAttachmentService],
  exports: [LlmAttachmentService],
})
export class LlmAttachmentsModule {}
