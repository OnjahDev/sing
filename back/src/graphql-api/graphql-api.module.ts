import { Module } from '@nestjs/common';
import { DatalakeSqlModule } from '../datalake-sql/datalake-sql.module';
import { KlipsoModule } from '../klipso/klipso.module';
import { AppSettingsModule } from '../app-settings/app-settings.module';
import { LlmModule } from '../llm/llm.module';
import { LlmAttachmentsModule } from '../llm-attachments/llm-attachments.module';
import { LlmAttachmentQueryResolver } from './llm-attachment-query.resolver';
import { LlmAttachmentMutationResolver } from './llm-attachment-mutation.resolver';
import { HealthResolver } from './health.resolver';
import { MeQueryResolver } from './me-query.resolver';
import { ExhibitorCatalogService } from './exhibitor-catalog.service';
import { ExhibitorFieldResolver } from './exhibitor-field.resolver';
import { SalespersonFieldResolver } from './salesperson-field.resolver';
import { ExhibitorQueryResolver } from './exhibitor-query.resolver';
import { ExhibitorFilterOptionsService } from './exhibitor-filter-options.service';
import { ExhibitorFilterOptionsResolver } from './exhibitor-filter-options.resolver';
import { ProductCatalogService } from './product-catalog.service';
import {
  ImageFieldResolver,
  ProductFieldResolver,
} from './product-field.resolver';
import { VasCatalogTreeService } from './vas-catalog-tree.service';
import { VasCatalogTreeQueryResolver } from './vas-catalog-tree-query.resolver';
import { VasCatalogTreeItemResolver } from './vas-catalog-tree-item.resolver';
import { ProductGroupFieldResolver } from './product-group-field.resolver';
import { ProductQueryResolver } from './product-query.resolver';
import { ExhibitorScoredProductService } from './exhibitor-scored-product.service';
import { ExhibitorScoredProductQueryResolver } from './exhibitor-scored-product-query.resolver';
import { ExhibitorRecommendedItemsService } from './exhibitor-recommended-items.service';
import {
  ExhibitorRecommendedItemResolver,
  ExhibitorRecommendedItemsQueryResolver,
} from './exhibitor-recommended-items-query.resolver';
import { SalespersonCatalogService } from './salesperson-catalog.service';
import { SalespersonQueryResolver } from './salesperson-query.resolver';
import { SessionSalespeopleService } from './session-salespeople.service';
import { SessionSecondarySalespeopleQueryResolver } from './session-secondary-salespeople-query.resolver';
import { SessionRevenueQueryResolver } from './session-revenue-query.resolver';
import { SessionVasKpisQueryResolver } from './session-vas-kpis-query.resolver';
import { ExhibitorAzureService } from './exhibitor-azure.service';
import { MarketingCodePredictionService } from './marketing-code-prediction.service';
import { SalonSessionLabelsService } from './salon-session-labels.service';
import { ProductVasSegmentService } from './product-vas-segment.service';
import { ExhibitorFinancialProfileQueryResolver } from './exhibitor-financial-profile-query.resolver';
import { ExhibitorSessionRollupsQueryResolver } from './exhibitor-session-rollups-query.resolver';
import { ExhibitorSessionLineItemsQueryResolver } from './exhibitor-session-line-items-query.resolver';
import { ExhibitorCurrentEditionNonVasQueryResolver } from './exhibitor-current-edition-non-vas-query.resolver';
import { ProductAudienceSegmentsQueryResolver } from './product-audience-segments-query.resolver';
import { ProductScoreGenerationFieldResolver } from './product-score-generation-field.resolver';
import { SfTaskCatalogService } from './sf-task-catalog.service';
import { SfTaskQueryResolver } from './sf-task-query.resolver';
import { RecommendationCartService } from './recommendation-cart.service';
import { RecommendationCartQueryResolver } from './recommendation-cart-query.resolver';
import { RecommendationCartMutationResolver } from './recommendation-cart-mutation.resolver';
import { RecommendationCartKlipsoFieldResolver } from './recommendation-cart-klipso-field.resolver';
import {
  KlipsoBasketExportMutationResolver,
  KlipsoBasketExportQueryResolver,
} from './klipso-basket-export.resolver';
import {
  CommercialActionPlanKlipsoFieldResolver,
  CommercialActionPlanKlipsoMutationResolver,
} from './commercial-action-plan-klipso-field.resolver';
import { CommercialActionPlanService } from './commercial-action-plan.service';
import { CommercialActionPlanQueryResolver } from './commercial-action-plan-query.resolver';
import { CommercialActionPlanMutationResolver } from './commercial-action-plan-mutation.resolver';
import { ExhibitorBriefSetMutationResolver } from './exhibitor-brief-set-mutation.resolver';
import { ExhibitorBriefSetQueryResolver } from './exhibitor-brief-set-query.resolver';
import {
  CommercialActionPlanFieldResolver,
  CommercialActionPlanProductFieldResolver,
} from './commercial-action-plan-field.resolver';
import { PromptTemplateService } from '../commercial-action-plan/prompt-template.service';
import { PromptVariablesBuilder } from '../commercial-action-plan/prompt-variables.builder';
import { ExhibitorBriefSetService } from '../commercial-action-plan/exhibitor-brief-set.service';
import { CommercialActionPlanGeneratorService } from '../commercial-action-plan/commercial-action-plan-generator.service';
import { Brief2NewsPipelineService } from '../commercial-action-plan/brief2-news-pipeline.service';
import { ArticleRelevanceClassifier } from '../commercial-action-plan/article-relevance.classifier';
import { SectorSourceDiscoveryService } from '../commercial-action-plan/sector-source-discovery.service';
import { SectorSourceDiscoveryResolver } from './sector-source-discovery.resolver';
import { NewsVerificationService } from '../commercial-action-plan/news-verification/news-verification.service';
import { ArticlePageFetcher } from '../commercial-action-plan/news-verification/article-page-fetcher';
import { NewsSearchConfigService } from '../commercial-action-plan/news-verification/news-search.config';
import { TavilySearchProvider } from '../commercial-action-plan/news-verification/tavily-search.provider';
import { NEWS_SEARCH_PROVIDER } from '../commercial-action-plan/news-verification/news-search-provider';
import { PromptPlaceholdersService } from '../commercial-action-plan/prompt-placeholders.service';
import { PromptCatalogService } from '../commercial-action-plan/prompt-catalog.service';
import { PromptCatalogQueryResolver } from './prompt-catalog-query.resolver';
import { ProductCatalogAdminService } from './product-catalog-admin.service';
import { ProductCatalogAdminQueryResolver } from './product-catalog-admin-query.resolver';
import { ProductCatalogAdminMutationResolver } from './product-catalog-admin-mutation.resolver';
import { SessionCommercialObjectiveService } from './session-commercial-objective.service';
import { SessionCommercialObjectiveQueryResolver } from './session-commercial-objective-query.resolver';
import { SessionCommercialObjectiveMutationResolver } from './session-commercial-objective-mutation.resolver';
import { SalespersonCommercialObjectiveService } from './salesperson-commercial-objective.service';
import { SalespersonCommercialObjectiveQueryResolver } from './salesperson-commercial-objective-query.resolver';
import { SalespersonCommercialObjectiveMutationResolver } from './salesperson-commercial-objective-mutation.resolver';
import { AppSettingsQueryResolver } from './app-settings-query.resolver';
import { PromptPreviewQueryResolver } from './prompt-preview-query.resolver';
import { AppPromptMutationResolver } from './app-prompt-mutation.resolver';

@Module({
  imports: [
    DatalakeSqlModule,
    KlipsoModule,
    AppSettingsModule,
    LlmModule,
    LlmAttachmentsModule,
  ],
  providers: [
    HealthResolver,
    MeQueryResolver,
    ProductCatalogService,
    ProductQueryResolver,
    ProductFieldResolver,
    ImageFieldResolver,
    ProductGroupFieldResolver,
    VasCatalogTreeService,
    VasCatalogTreeQueryResolver,
    VasCatalogTreeItemResolver,
    ExhibitorCatalogService,
    ExhibitorQueryResolver,
    ExhibitorFilterOptionsService,
    ExhibitorFilterOptionsResolver,
    ExhibitorFieldResolver,
    SalespersonFieldResolver,
    ExhibitorScoredProductService,
    ExhibitorScoredProductQueryResolver,
    ExhibitorRecommendedItemsService,
    ExhibitorRecommendedItemsQueryResolver,
    ExhibitorRecommendedItemResolver,
    SessionSalespeopleService,
    SessionSecondarySalespeopleQueryResolver,
    SalespersonCatalogService,
    SalespersonQueryResolver,
    SessionRevenueQueryResolver,
    SessionVasKpisQueryResolver,
    MarketingCodePredictionService,
    SalonSessionLabelsService,
    ExhibitorAzureService,
    ProductVasSegmentService,
    ExhibitorFinancialProfileQueryResolver,
    ExhibitorSessionRollupsQueryResolver,
    ExhibitorSessionLineItemsQueryResolver,
    ExhibitorCurrentEditionNonVasQueryResolver,
    ProductAudienceSegmentsQueryResolver,
    ProductScoreGenerationFieldResolver,
    SfTaskCatalogService,
    SfTaskQueryResolver,
    RecommendationCartService,
    RecommendationCartQueryResolver,
    RecommendationCartMutationResolver,
    RecommendationCartKlipsoFieldResolver,
    KlipsoBasketExportMutationResolver,
    KlipsoBasketExportQueryResolver,
    CommercialActionPlanKlipsoFieldResolver,
    CommercialActionPlanKlipsoMutationResolver,
    CommercialActionPlanService,
    CommercialActionPlanQueryResolver,
    CommercialActionPlanMutationResolver,
    ExhibitorBriefSetMutationResolver,
    ExhibitorBriefSetQueryResolver,
    CommercialActionPlanFieldResolver,
    CommercialActionPlanProductFieldResolver,
    PromptTemplateService,
    PromptVariablesBuilder,
    CommercialActionPlanGeneratorService,
    Brief2NewsPipelineService,
    ArticleRelevanceClassifier,
    NewsVerificationService,
    ArticlePageFetcher,
    NewsSearchConfigService,
    TavilySearchProvider,
    { provide: NEWS_SEARCH_PROVIDER, useExisting: TavilySearchProvider },
    SectorSourceDiscoveryService,
    SectorSourceDiscoveryResolver,
    ExhibitorBriefSetService,
    PromptPlaceholdersService,
    PromptCatalogService,
    PromptCatalogQueryResolver,
    ProductCatalogAdminService,
    ProductCatalogAdminQueryResolver,
    ProductCatalogAdminMutationResolver,
    SessionCommercialObjectiveService,
    SessionCommercialObjectiveQueryResolver,
    SessionCommercialObjectiveMutationResolver,
    SalespersonCommercialObjectiveService,
    SalespersonCommercialObjectiveQueryResolver,
    SalespersonCommercialObjectiveMutationResolver,
    AppSettingsQueryResolver,
    PromptPreviewQueryResolver,
    AppPromptMutationResolver,
    LlmAttachmentQueryResolver,
    LlmAttachmentMutationResolver,
  ],
})
export class GraphqlApiModule {}
