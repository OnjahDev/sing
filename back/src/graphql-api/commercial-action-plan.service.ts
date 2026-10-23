import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CommercialActionPlanStructuredContent,
  StoredCommercialActionPlanContent,
} from '../commercial-action-plan/commercial-action-plan-content.types';

const planInclude = {
  products: {
    orderBy: { nameFr: 'asc' as const },
    include: { product: { select: { code: true } } },
  },
  briefSet: true,
};

export type CommercialActionPlanRecord = {
  id: string;
  salespersonId: string;
  exhibitorId: string;
  briefSetId: string | null;
  version: number;
  name: string | null;
  content: Prisma.JsonValue;
  createdAt: Date;
  products: Array<{
    id: string;
    productId: string;
    nameFr: string;
    nameEn: string;
    quantity: number;
    product: { code: string };
  }>;
  briefSet: {
    id: string;
    brief1: string;
    brief2: string;
  } | null;
};

type CommercialActionPlanDelegate = {
  findMany: (args: {
    where: { salespersonId: string; exhibitorId: string };
    orderBy: { createdAt: 'desc' };
    include: typeof planInclude;
  }) => Promise<CommercialActionPlanRecord[]>;
  create: (args: {
    data: {
      salespersonId: string;
      exhibitorId: string;
      briefSetId: string;
      version: number;
      content: StoredCommercialActionPlanContent;
      products: {
        create: Array<{
          productId: string;
          nameFr: string;
          nameEn: string;
          quantity: number;
        }>;
      };
    };
    include: typeof planInclude;
  }) => Promise<CommercialActionPlanRecord>;
  findUnique: (args: {
    where: { id: string };
    include: typeof planInclude;
  }) => Promise<CommercialActionPlanRecord | null>;
  update: (args: {
    where: { id: string };
    data: { name: string | null };
    include: typeof planInclude;
  }) => Promise<CommercialActionPlanRecord>;
  delete: (args: {
    where: { id: string };
  }) => Promise<CommercialActionPlanRecord>;
};

@Injectable()
export class CommercialActionPlanService {
  constructor(private readonly prisma: PrismaService) {}

  private plans(): CommercialActionPlanDelegate {
    return (
      this.prisma as unknown as {
        commercialActionPlan: CommercialActionPlanDelegate;
      }
    ).commercialActionPlan;
  }

  async listForExhibitor(
    salespersonId: string,
    exhibitorId: string,
  ): Promise<CommercialActionPlanRecord[]> {
    return this.plans().findMany({
      where: { salespersonId, exhibitorId },
      orderBy: { createdAt: 'desc' },
      include: planInclude,
    });
  }

  async createFromGenerated(params: {
    salespersonId: string;
    exhibitorId: string;
    briefSetId: string;
    content: CommercialActionPlanStructuredContent;
    products: Array<{
      productId: string;
      nameFr: string;
      nameEn: string;
      quantity: number;
    }>;
  }): Promise<CommercialActionPlanRecord> {
    const {
      brief1: _b1,
      brief2: _b2,
      ...contentWithoutBriefs
    } = params.content satisfies CommercialActionPlanStructuredContent;

    return this.plans().create({
      data: {
        salespersonId: params.salespersonId,
        exhibitorId: params.exhibitorId,
        briefSetId: params.briefSetId,
        version: 1,
        content: contentWithoutBriefs,
        products: {
          create: params.products.map((p) => ({
            productId: p.productId,
            nameFr: p.nameFr,
            nameEn: p.nameEn,
            quantity: p.quantity,
          })),
        },
      },
      include: planInclude,
    });
  }

  async findById(id: string): Promise<CommercialActionPlanRecord | null> {
    return this.plans().findUnique({
      where: { id },
      include: planInclude,
    });
  }

  async renameById(
    id: string,
    name: string | null,
  ): Promise<CommercialActionPlanRecord> {
    return this.plans().update({
      where: { id },
      data: { name },
      include: planInclude,
    });
  }

  async deleteById(id: string): Promise<boolean> {
    await this.plans().delete({ where: { id } });
    return true;
  }
}
