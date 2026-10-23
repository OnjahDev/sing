import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import type { Exhibitor } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { decimalToGraphqlString } from './exhibitor-prio.helpers';
import {
  loadExhibitorPrioRow,
  type ExhibitorGraphqlParent,
} from './exhibitor-prio-row.loader';

@Resolver('Exhibitor')
export class ExhibitorFieldResolver {
  constructor(private readonly prisma: PrismaService) {}

  @ResolveField('salespersonId')
  salespersonId(@Parent() exhibitor: Exhibitor): string | null {
    return exhibitor.salespersonId ?? null;
  }

  @ResolveField('registrationDate')
  registrationDate(@Parent() exhibitor: Exhibitor): string | null {
    return exhibitor.registrationDate?.toISOString() ?? null;
  }

  @ResolveField('nbEditions')
  nbEditions(@Parent() exhibitor: Exhibitor): number | null {
    return exhibitor.nbEditions ?? null;
  }

  @ResolveField('requestedSurfaceSqm')
  requestedSurfaceSqm(@Parent() exhibitor: Exhibitor): string | null {
    return decimalToGraphqlString(exhibitor.requestedSurfaceSqm);
  }

  @ResolveField('prioRank')
  async prioRank(
    @Parent() parent: ExhibitorGraphqlParent,
  ): Promise<number | null> {
    const row = await loadExhibitorPrioRow(this.prisma, parent);
    return row?.rank ?? null;
  }

  @ResolveField('caHorsVas')
  async caHorsVas(
    @Parent() parent: ExhibitorGraphqlParent,
  ): Promise<string | null> {
    const row = await loadExhibitorPrioRow(this.prisma, parent);
    return row ? decimalToGraphqlString(row.caHorsVas) : null;
  }

  @ResolveField('caVas')
  async caVas(
    @Parent() parent: ExhibitorGraphqlParent,
  ): Promise<string | null> {
    const row = await loadExhibitorPrioRow(this.prisma, parent);
    return row ? decimalToGraphqlString(row.caVas) : null;
  }

  @ResolveField('surfaceStandNu')
  async surfaceStandNu(
    @Parent() parent: ExhibitorGraphqlParent,
  ): Promise<string | null> {
    const row = await loadExhibitorPrioRow(this.prisma, parent);
    return row ? decimalToGraphqlString(row.surfaceStandNu) : null;
  }

  @ResolveField('surfaceStandNuPrec')
  async surfaceStandNuPrec(
    @Parent() parent: ExhibitorGraphqlParent,
  ): Promise<string | null> {
    const row = await loadExhibitorPrioRow(this.prisma, parent);
    return row ? decimalToGraphqlString(row.surfaceStandNuPrec) : null;
  }

  @ResolveField('caHorsVasPrec')
  async caHorsVasPrec(
    @Parent() parent: ExhibitorGraphqlParent,
  ): Promise<string | null> {
    const row = await loadExhibitorPrioRow(this.prisma, parent);
    return row ? decimalToGraphqlString(row.caHorsVasPrec) : null;
  }

  @ResolveField('caVasPrec')
  async caVasPrec(
    @Parent() parent: ExhibitorGraphqlParent,
  ): Promise<string | null> {
    const row = await loadExhibitorPrioRow(this.prisma, parent);
    return row ? decimalToGraphqlString(row.caVasPrec) : null;
  }

  @ResolveField('anneeParticipationPrec')
  async anneeParticipationPrec(
    @Parent() parent: ExhibitorGraphqlParent,
  ): Promise<number | null> {
    const row = await loadExhibitorPrioRow(this.prisma, parent);
    return row?.anneeParticipationPrec ?? null;
  }

  @ResolveField('potentielVas')
  async potentielVas(
    @Parent() parent: ExhibitorGraphqlParent,
  ): Promise<string | null> {
    const row = await loadExhibitorPrioRow(this.prisma, parent);
    return row ? decimalToGraphqlString(row.potentielVas) : null;
  }

  @ResolveField('incrementVas')
  async incrementVas(
    @Parent() parent: ExhibitorGraphqlParent,
  ): Promise<string | null> {
    const row = await loadExhibitorPrioRow(this.prisma, parent);
    return row ? decimalToGraphqlString(row.incrementVas) : null;
  }

  @ResolveField('surfaceDelta')
  async surfaceDelta(
    @Parent() parent: ExhibitorGraphqlParent,
  ): Promise<string | null> {
    const row = await loadExhibitorPrioRow(this.prisma, parent);
    return row ? decimalToGraphqlString(row.surfaceDelta) : null;
  }
}
