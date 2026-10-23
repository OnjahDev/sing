import { Module } from '@nestjs/common';
import { LlmCallQueue } from './llm-call-queue.service';
import { MistralAgentProvisioner } from './mistral-agent.provisioner';
import { MistralClient } from './mistral.client';
import { MistralConversationsClient } from './mistral-conversations.client';
import { MistralFilesClient } from './mistral-files.client';
import { MistralConfigService } from './mistral.config';

@Module({
  providers: [
    MistralConfigService,
    LlmCallQueue,
    MistralClient,
    MistralConversationsClient,
    MistralAgentProvisioner,
    MistralFilesClient,
  ],
  exports: [
    MistralConfigService,
    LlmCallQueue,
    MistralClient,
    MistralConversationsClient,
    MistralAgentProvisioner,
    MistralFilesClient,
  ],
})
export class MistralModule {}
