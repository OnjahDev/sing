import { Global, Module } from '@nestjs/common';
import { AuthScopeService } from './auth-scope.service';

@Global()
@Module({
  providers: [AuthScopeService],
  exports: [AuthScopeService],
})
export class AuthScopeModule {}
