import { Args, Context, Mutation, Query, Resolver } from '@nestjs/graphql';
import type { GraphqlRequestContext } from '../auth-scope/graphql-context';
import {
  requireRoleAdmin,
  requireRoleManagerOrAdmin,
} from '../auth-scope/graphql-context';
import { SfTaskCleanupService } from '../salesforce/sf-task-cleanup.service';
import { SessionService } from './session.service';

/**
 * Autorisation de synchro Salesforce d'un salon, et suppression des tâches déjà créées.
 *
 * Les deux sont séparés à dessein : la bascule du drapeau ne touche à rien côté Salesforce
 * (elle décide seulement de ce que fera le PROCHAIN recalcul), et la suppression est une
 * action explicite, distincte, réservée à un salon dont la synchro est déjà coupée.
 */
@Resolver()
export class SessionSfTaskSyncResolver {
  constructor(
    private readonly sessions: SessionService,
    private readonly cleanup: SfTaskCleanupService,
  ) {}

  @Query('sfTaskSyncPreview')
  async sfTaskSyncPreview(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
  ) {
    requireRoleManagerOrAdmin(ctx);
    return this.cleanup.previewSync(sessionId);
  }

  @Query('sfTaskDeletionPreview')
  async sfTaskDeletionPreview(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
  ) {
    requireRoleAdmin(ctx);
    return this.cleanup.previewDeletion(sessionId);
  }

  @Query('sfTaskDeletionJobs')
  async sfTaskDeletionJobs(@Context() ctx: GraphqlRequestContext) {
    requireRoleManagerOrAdmin(ctx);
    return this.cleanup.listDeletionJobs();
  }

  @Query('sessionsWithOrphanSfTasks')
  async sessionsWithOrphanSfTasks(@Context() ctx: GraphqlRequestContext) {
    requireRoleAdmin(ctx);
    return this.cleanup.listSessionsWithOrphanSfTasks();
  }

  @Mutation('setSessionSfTaskSyncEnabled')
  async setSessionSfTaskSyncEnabled(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
    @Args('enabled') enabled: boolean,
  ) {
    // ADMIN action: the 28/07/2026 incident came from a demo of the interface. Adding
    // and removing a salon have no Salesforce effect anymore. Note: requireRoleAdmin
    // temporarily lets MANAGER through as well (issue #26).
    const scope = requireRoleAdmin(ctx);
    return this.sessions.setSfTaskSyncEnabled(
      sessionId,
      enabled,
      scope.user.email,
    );
  }

  @Mutation('deleteSessionSfTasks')
  async deleteSessionSfTasks(
    @Context() ctx: GraphqlRequestContext,
    @Args('sessionId') sessionId: string,
  ) {
    const scope = requireRoleAdmin(ctx);
    return this.cleanup.startDeletion(sessionId, scope.user.email);
  }
}
