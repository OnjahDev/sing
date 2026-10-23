import type { TFunction } from "i18next";
import type {
  ExhibitorFidelity,
  ExhibitorSfStatus,
  ProspectionState,
} from "@comexposium_vas/graphql";

type ExhibitorsT = TFunction<"exhibitors">;

export function fidelityLabel(t: ExhibitorsT, code: ExhibitorFidelity): string {
  return t(`fidelity.${code}` as "fidelity.ULTRA_LOYAL", { defaultValue: code });
}

export function sfStatusLabel(t: ExhibitorsT, code: ExhibitorSfStatus): string {
  return t(`sfStatus.${code}` as "sfStatus.NOT_CONTACTED", {
    defaultValue: code,
  });
}

export function prospectionStateLabel(
  t: ExhibitorsT,
  code: ProspectionState,
): string {
  return t(`prospectionState.${code}` as "prospectionState.INSCRIT_ENREGISTRE", {
    defaultValue: code,
  });
}

export function implantationLabel(t: ExhibitorsT, code: string): string {
  return t(`implantation.${code}` as "implantation.STARTUP", {
    defaultValue: code,
  });
}

export function activityCategoryLabel(t: ExhibitorsT, code: string): string {
  return t(`activityCategory.${code}` as "activityCategory.LUNETTES", {
    defaultValue: code,
  });
}

export function activityDomainLabel(t: ExhibitorsT, code: string): string {
  return t(`activityDomain.${code}` as "activityDomain.LUNETTES_DOMAIN", {
    defaultValue: code,
  });
}
