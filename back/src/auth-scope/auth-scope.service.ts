import { Injectable } from '@nestjs/common';
import type { AppRole } from '@prisma/client';
import { auth } from '../auth';
import { PrismaService } from '../prisma/prisma.service';

export type RequestUser = { id: string; email: string; name: string };

export type RequestScope = {
  user: RequestUser;
  role: AppRole | null;
  salespersonId: string | null;
};

type NodeHeaders = Record<string, string | string[] | undefined>;

function toFetchHeaders(reqHeaders: NodeHeaders): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(reqHeaders)) {
    if (value == null) continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, String(value));
    }
  }
  return headers;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

@Injectable()
export class AuthScopeService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Résout la session Better Auth puis le rôle applicatif (et le commercial lié,
   * pour un SALES). Backfill `EmailRoleGrant.userId` et `Salesperson.userId`
   * lorsque l’email correspond.
   */
  async resolveScope(reqHeaders: NodeHeaders): Promise<RequestScope | null> {
    const headers = toFetchHeaders(reqHeaders);
    const session = await auth.api.getSession({ headers });
    if (!session?.user) {
      return null;
    }
    const user = session.user;
    const emailNorm = normalizeEmail(user.email);

    let grant = await this.prisma.emailRoleGrant.findUnique({
      where: { userId: user.id },
    });

    if (!grant) {
      const byEmail = await this.prisma.emailRoleGrant.findUnique({
        where: { email: emailNorm },
      });
      if (byEmail && !byEmail.userId) {
        grant = await this.prisma.emailRoleGrant.update({
          where: { id: byEmail.id },
          data: { userId: user.id },
        });
      } else {
        grant = byEmail;
      }
    }

    const baseUser: RequestUser = {
      id: user.id,
      email: user.email,
      name: user.name,
    };

    // Plus de whitelist : tout profil authentifié (déjà filtré par le tenant
    // Entra) obtient MANAGER par défaut. EmailRoleGrant ne sert plus qu'à
    // attribuer explicitement ADMIN ou SALES à certains emails.
    if (!grant) {
      return { user: baseUser, role: 'MANAGER', salespersonId: null };
    }

    let salespersonId = grant.salespersonId;
    if (!salespersonId) {
      const sp = await this.prisma.salesperson.findUnique({
        where: { email: emailNorm },
      });
      if (sp) {
        salespersonId = sp.id;
        await this.prisma.emailRoleGrant.update({
          where: { id: grant.id },
          data: { salespersonId: sp.id },
        });
        if (!sp.userId) {
          await this.prisma.salesperson
            .update({ where: { id: sp.id }, data: { userId: user.id } })
            .catch(() => {
              /* no-op : un autre user déjà lié, on garde le grant */
            });
        }
      }
    } else {
      const sp = await this.prisma.salesperson.findUnique({
        where: { id: salespersonId },
      });
      if (sp && !sp.userId) {
        await this.prisma.salesperson
          .update({ where: { id: sp.id }, data: { userId: user.id } })
          .catch(() => {
            /* no-op */
          });
      }
    }

    return { user: baseUser, role: grant.role, salespersonId };
  }
}
