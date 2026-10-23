import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import sql from 'mssql';
import type { config as MssqlConfig } from 'mssql';
import { parseDatalakeSqlConfig } from './datalake-sql.config';
import {
  SESSION_REVENUE_SQL,
  type SessionRevenueRow,
} from './session-revenue.query';
import {
  SESSION_VAS_AVERAGE_BASKET_SQL,
  type SessionVasAverageBasketRow,
} from './session-vas-average-basket.query';
import {
  SESSION_VAS_PENETRATION_SQL,
  type SessionVasPenetrationRow,
} from './session-vas-penetration.query';
import { lookupSalesforceAccountIdByCompanyName } from './lookup-salesforce-account-id';
import { lookupSalesforceOpportunityIdByCompanyName } from './lookup-salesforce-opportunity-id';
import { lookupSalesforceUserIdByEmail } from './lookup-salesforce-user-id';

function formatRevenueHt(value: unknown): string {
  if (value === null || value === undefined) {
    return '0';
  }
  const n = Number(value);
  if (Number.isNaN(n)) {
    return '0';
  }
  return n.toFixed(2);
}

function formatPenetrationRate(value: unknown): string {
  if (value === null || value === undefined) {
    return '0';
  }
  const n = Number(value);
  if (Number.isNaN(n)) {
    return '0';
  }
  return n.toFixed(8);
}

function formatAverageBasketHt(value: unknown): string {
  if (value === null || value === undefined) {
    return '0';
  }
  const n = Number(value);
  if (Number.isNaN(n)) {
    return '0';
  }
  return n.toFixed(2);
}

@Injectable()
export class DatalakeSqlService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatalakeSqlService.name);
  private config: MssqlConfig | null = null;
  private pool: sql.ConnectionPool | null = null;

  async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === 'test') {
      return;
    }
    this.config = parseDatalakeSqlConfig(process.env);
    if (!this.config) {
      return;
    }
    try {
      await this.connect();
    } catch (err) {
      this.logger.warn(
        `Azure SQL DataLake indisponible au démarrage (${formatConnectionError(err)}). ` +
          'Le backend continue ; les requêtes DataLake échoueront jusqu’à reconnexion.',
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      await this.pool.close();
      this.pool = null;
    }
  }

  private async connect(): Promise<void> {
    if (this.pool || !this.config) {
      return;
    }
    const pool = new sql.ConnectionPool(this.config);
    await pool.connect();
    this.pool = pool;
  }

  private async ensurePool(): Promise<sql.ConnectionPool> {
    if (this.pool) {
      return this.pool;
    }
    if (!this.config) {
      throw new ServiceUnavailableException(
        'Connexion Azure SQL DataLake non configurée (variables DATALAKE_SQL_SERVER, DATALAKE_SQL_DATABASE, DATALAKE_SQL_USER, DATALAKE_SQL_PASSWORD).',
      );
    }
    try {
      await this.connect();
    } catch (err) {
      throw new ServiceUnavailableException(
        `Connexion Azure SQL DataLake indisponible (${formatConnectionError(err)}).`,
      );
    }
    if (!this.pool) {
      throw new ServiceUnavailableException(
        'Connexion Azure SQL DataLake indisponible.',
      );
    }
    return this.pool;
  }

  /**
   * Vrai si les variables `DATALAKE_SQL_*` sont renseignées, indépendamment de l'état
   * de la connexion. Permet de distinguer « environnement sans datalake » (dev, CI) de
   * « datalake configuré mais injoignable » — les deux n'appellent pas la même décision
   * côté garde-fous Klipso.
   */
  isConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
    return parseDatalakeSqlConfig(env) !== null;
  }

  /**
   * Requête paramétrée générique sur le pool DataLake (schéma `dwh`, etc.).
   */
  async runQuery<T extends Record<string, unknown>>(
    queryText: string,
    setup?: (req: sql.Request) => void,
  ): Promise<T[]> {
    const pool = await this.ensurePool();
    const request = pool.request();
    setup?.(request);
    const result = await request.query<T>(queryText);
    return result.recordset ?? [];
  }

  /**
   * Somme du CA commandé HT pour une session lake (`[SESSION]`).
   * @param vasOnly si vrai, uniquement les lignes avec code marketing VAS renseigné.
   */
  async getSessionRevenueHt(
    session: string,
    vasOnly: boolean,
  ): Promise<string> {
    const pool = await this.ensurePool();
    const result = await pool
      .request()
      .input('session', sql.NVarChar(400), session)
      .input('vasOnly', sql.Bit, vasOnly ? 1 : 0)
      .query<SessionRevenueRow>(SESSION_REVENUE_SQL);
    const row = result.recordset[0];
    return formatRevenueHt(row?.ca_ht);
  }

  /** Ratio 0–1 (exposants avec au moins une ligne VAS / exposants distincts). */
  async getSessionVasPenetrationRate(session: string): Promise<string> {
    const pool = await this.ensurePool();
    const result = await pool
      .request()
      .input('session', sql.NVarChar(400), session)
      .query<SessionVasPenetrationRow>(SESSION_VAS_PENETRATION_SQL);
    const row = result.recordset[0];
    return formatPenetrationRate(row?.taux_penetration_vas);
  }

  /** Panier moyen CA VAS (moyenne des ca_vas > 0 par compte). */
  async getSessionVasAverageBasketHt(session: string): Promise<string> {
    const pool = await this.ensurePool();
    const result = await pool
      .request()
      .input('session', sql.NVarChar(400), session)
      .query<SessionVasAverageBasketRow>(SESSION_VAS_AVERAGE_BASKET_SQL);
    const row = result.recordset[0];
    return formatAverageBasketHt(row?.panier_moyen_acheteur_vas);
  }

  /**
   * Résout l’identifiant utilisateur Salesforce (`OwnerId`) à partir de l’email commercial
   * et de la session lake, via `[ID SF commercial]` + `[Email commercial]` sur `mvp_ai_vas_prospection`.
   */
  async getSalesforceUserIdByEmail(
    email: string,
    session: string,
  ): Promise<string | null> {
    const pool = await this.ensurePool();
    return lookupSalesforceUserIdByEmail(pool, email, session);
  }

  /**
   * Id compte Salesforce (001…) pour un exposant, via `[Id SF du compte]` sur ventes.
   */
  async getSalesforceAccountIdByCompanyName(
    companyName: string,
    session: string,
  ): Promise<string | null> {
    const pool = await this.ensurePool();
    return lookupSalesforceAccountIdByCompanyName(pool, companyName, session);
  }

  /**
   * Id opportunité Salesforce (006…) pour un exposant, via `[ID SF opportunite]`
   * sur `mvp_ai_vas_prospection`. Sert de `WhatId` (lien) sur la tâche VAS.
   */
  async getSalesforceOpportunityIdByCompanyName(
    companyName: string,
    session: string,
  ): Promise<string | null> {
    const pool = await this.ensurePool();
    return lookupSalesforceOpportunityIdByCompanyName(
      pool,
      companyName,
      session,
    );
  }
}

function formatConnectionError(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }
  return String(err);
}
