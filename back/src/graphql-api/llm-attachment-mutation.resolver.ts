import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleManagerOrAdmin } from '../auth-scope/graphql-context';
import { LlmAttachmentService } from '../llm-attachments/llm-attachment.service';

@Resolver()
export class LlmAttachmentMutationResolver {
  constructor(private readonly attachments: LlmAttachmentService) {}

  @Mutation('setLlmAttachmentEnabled')
  async setLlmAttachmentEnabled(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('id') id: string,
    @Args('enabled') enabled: boolean,
  ) {
    requireRoleManagerOrAdmin(ctx);
    return this.attachments.setEnabled(sessionId, id, enabled);
  }

  @Mutation('setLlmAttachmentLanguage')
  async setLlmAttachmentLanguage(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('id') id: string,
    @Args('language') language: 'FR' | 'EN',
  ) {
    requireRoleManagerOrAdmin(ctx);
    return this.attachments.setLanguage(sessionId, id, language);
  }

  @Mutation('deleteLlmAttachment')
  async deleteLlmAttachment(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('id') id: string,
  ) {
    requireRoleManagerOrAdmin(ctx);
    await this.attachments.delete(sessionId, id);
    return true;
  }
}
