import {
  OPTICAL_TRADE_PRESS,
  type Brief2SearchConfig,
} from '../src/commercial-action-plan/brief2-search-specs';
import { getBrief2NewsDefaults } from '../src/commercial-action-plan/brief2-news-defaults';

/**
 * Config de recherche du pilote optique pour les scripts de diagnostic : presse pro
 * optique (fixture `OPTICAL_TRADE_PRESS`) + mots-clés d'enrichissement globaux du JSON.
 * Reproduit la stratégie SILMO sans dépendre de la base.
 */
export function opticalPilotSearchConfig(): Brief2SearchConfig {
  return {
    tradePressDomains: OPTICAL_TRADE_PRESS,
    enrichmentKeywords: getBrief2NewsDefaults().enrichmentKeywords,
  };
}
