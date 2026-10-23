import { Args, Context, Query, Resolver } from '@nestjs/graphql';
import { NotFoundException } from '@nestjs/common';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import { requireRoleManagerOrAdmin } from '../auth-scope/graphql-context';
import { PromptVariablesBuilder } from '../commercial-action-plan/prompt-variables.builder';
import { resolveCallBriefLocale } from '../commercial-action-plan/output-locale';
import { PrismaService } from '../prisma/prisma.service';

const MISSING_VALUE = 'n.c.';

@Resolver()
export class PromptPreviewQueryResolver {
  constructor(
    private readonly prisma: PrismaService,
    private readonly variables: PromptVariablesBuilder,
  ) {}

  @Query('promptPreviewVariables')
  async promptPreviewVariables(
    @Context() ctx: GraphqlRequestContext,
    @Args('exhibitorId') exhibitorId: string,
  ) {
    requireRoleManagerOrAdmin(ctx);

    const exhibitor = await this.prisma.exhibitor.findUnique({
      where: { id: exhibitorId },
    });
    if (!exhibitor) {
      throw new NotFoundException(`Exposant introuvable : ${exhibitorId}`);
    }

    const locale = resolveCallBriefLocale(exhibitor);
    const vars = await this.variables.buildForExhibitorContext(exhibitor, {
      locale,
    });

    return Object.entries(vars).map(([key, value]) => ({
      key,
      value,
      resolved: value.trim() !== '' && value !== MISSING_VALUE,
    }));
  }
}
