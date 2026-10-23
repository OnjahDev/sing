import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { GraphQLModule } from '@nestjs/graphql';
import { ServeStaticModule } from '@nestjs/serve-static';
import { getGraphqlSchemaPath } from './graphql-schema-path';
import { GraphqlApiModule } from './graphql-api/graphql-api.module';
import { PrismaModule } from './prisma/prisma.module';
import { AuthScopeModule } from './auth-scope/auth-scope.module';
import { AuthScopeService } from './auth-scope/auth-scope.service';
import type { GraphqlRequestContext } from './auth-scope/graphql-context';
import { getItemsImageDir } from './lib/data-paths';
import { PowerbiModule } from './powerbi/powerbi.module';
import { SalesforceModule } from './salesforce/salesforce.module';
import { LlmAttachmentsModule } from './llm-attachments/llm-attachments.module';
import { RecoModule } from './reco/reco.module';
import { SessionModule } from './session/session.module';
import { KlipsoModule } from './klipso/klipso.module';
import { GraphqlJsonScalar } from './graphql-api/graphql-json.scalar';

type ContextRequest = {
  headers: Record<string, string | string[] | undefined>;
};

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.local'],
    }),
    ScheduleModule.forRoot(),
    ServeStaticModule.forRoot({
      rootPath: getItemsImageDir(),
      serveRoot: '/static/product-images',
      serveStaticOptions: { index: false, fallthrough: true },
    }),
    PrismaModule,
    SessionModule,
    AuthScopeModule,
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      imports: [AuthScopeModule],
      inject: [AuthScopeService],
      useFactory: (authScopeService: AuthScopeService) => ({
        path: '/graphql',
        // Sans ce false, @nestjs/apollo monte l'ancien GraphQL Playground dès que
        // NODE_ENV != production — donc sur staging, qui tourne en development
        // (deploy/README.md). Cela exposerait l'explorateur et le schéma complet
        // sur /graphql, et instancierait un plugin qui embarque Apollo Server v4
        // (end-of-life depuis janvier 2026). Le front consomme l'API directement,
        // aucun explorateur n'est nécessaire : pour en obtenir un en local, passer
        // `graphiql: true`, qui est l'outil maintenu.
        playground: false,
        typePaths: [getGraphqlSchemaPath()],
        sortSchema: true,
        resolvers: { JSON: GraphqlJsonScalar },
        context: async ({
          req,
          res,
        }: {
          req: ContextRequest;
          res: unknown;
        }): Promise<GraphqlRequestContext> => {
          const scope = await authScopeService.resolveScope(req.headers);
          return { req, res, scope };
        },
      }),
    }),
    GraphqlApiModule,
    PowerbiModule,
    SalesforceModule,
    LlmAttachmentsModule,
    RecoModule,
    KlipsoModule,
  ],
})
export class AppModule {}
