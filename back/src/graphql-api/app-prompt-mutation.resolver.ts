import { Args, Context, Mutation, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import {
  requireRoleAdmin,
  requireRoleManagerOrAdmin,
} from '../auth-scope/graphql-context';
import {
  AppSettingService,
  type AppPromptType,
  type LlmMode,
  type LlmModelTier,
} from '../app-settings/app-setting.service';
import { PromptService } from '../app-settings/prompt.service';

@Resolver()
export class AppPromptMutationResolver {
  constructor(
    private readonly prompts: PromptService,
    private readonly settings: AppSettingService,
  ) {}

  @Mutation('createAppPrompt')
  async createAppPrompt(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('type') type: AppPromptType,
    @Args('name') name: string,
    @Args('description', { nullable: true }) description: string | null,
    @Args('content') content: string,
  ) {
    requireRoleManagerOrAdmin(ctx);
    return this.prompts.create({ sessionId, type, name, description, content });
  }

  @Mutation('updateAppPrompt')
  async updateAppPrompt(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('id') id: string,
    @Args('name', { nullable: true }) name: string | null,
    @Args('description', { nullable: true }) description: string | null,
    @Args('content', { nullable: true }) content: string | null,
  ) {
    requireRoleManagerOrAdmin(ctx);
    return this.prompts.update(id, sessionId, { name, description, content });
  }

  @Mutation('deleteAppPrompt')
  async deleteAppPrompt(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('id') id: string,
  ): Promise<boolean> {
    requireRoleManagerOrAdmin(ctx);
    await this.prompts.delete(id, sessionId);
    return true;
  }

  @Mutation('setActiveAppPrompt')
  async setActiveAppPrompt(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('type') type: AppPromptType,
    @Args('id') id: string,
  ) {
    requireRoleManagerOrAdmin(ctx);
    await this.settings.setActivePrompt(type, id, sessionId);
    return this.settings.getSnapshot(sessionId);
  }

  @Mutation('setLlmMode')
  async setLlmMode(
    @Context() ctx: GraphqlRequestContext,
    @Args('mode') mode: LlmMode,
    @Args('sessionId') sessionId: string,
  ) {
    requireRoleAdmin(ctx);
    await this.settings.setLlmMode(mode);
    return this.settings.getSnapshot(sessionId);
  }

  @Mutation('setLlmModelSettings')
  async setLlmModelSettings(
    @Context() ctx: GraphqlRequestContext,
    @Args('modelTier') modelTier: LlmModelTier,
    @Args('modelTemperature', { nullable: true })
    modelTemperature: number | null,
    @Args('searchTemperature') searchTemperature: number,
    @Args('sessionId') sessionId: string,
  ) {
    requireRoleAdmin(ctx);
    await this.settings.setLlmModelSettings({
      modelTier,
      modelTemperature: modelTemperature ?? null,
      searchTemperature,
    });
    return this.settings.getSnapshot(sessionId);
  }
}
