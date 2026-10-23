import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleManagerOrAdmin } from '../auth-scope/graphql-context';
import { LlmAttachmentService } from '../llm-attachments/llm-attachment.service';

@Resolver()
export class LlmAttachmentQueryResolver {
  constructor(private readonly attachments: LlmAttachmentService) {}

  @Query('llmAttachments')
  async llmAttachments(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
  ) {
    requireRoleManagerOrAdmin(ctx);
    return this.attachments.list(sessionId);
  }
}
