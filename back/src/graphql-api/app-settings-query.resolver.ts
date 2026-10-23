import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleManagerOrAdmin } from '../auth-scope/graphql-context';
import {
  AppSettingService,
  type AppPromptType,
} from '../app-settings/app-setting.service';
import { PromptService } from '../app-settings/prompt.service';
import { PromptPlaceholdersService } from '../commercial-action-plan/prompt-placeholders.service';

@Resolver()
export class AppSettingsQueryResolver {
  constructor(
    private readonly settings: AppSettingService,
    private readonly prompts: PromptService,
    private readonly placeholders: PromptPlaceholdersService,
  ) {}

  @Query('appSettings')
  async appSettings(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
  ) {
    requireRoleManagerOrAdmin(ctx);
    return this.settings.getSnapshot(sessionId);
  }

  @Query('appPrompts')
  async appPrompts(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('type', { nullable: true, type: () => String })
    type: AppPromptType | null,
  ) {
    requireRoleManagerOrAdmin(ctx);
    return this.prompts.list(sessionId, type ?? undefined);
  }

  @Query('promptPlaceholders')
  promptPlaceholders(@Context() ctx: GraphqlRequestContext) {
    requireRoleManagerOrAdmin(ctx);
    return this.placeholders.list();
  }
}
