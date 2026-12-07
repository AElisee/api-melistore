import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthAdminController } from './admin/auth-admin.controller.js';
import { AuthAdminService } from './admin/auth-admin.service.js';
import { AuthGuard } from './auth.guard.js';
import { AuthClientController } from './client/auth-client.controller.js';
import { AuthClientService } from './client/auth-client.service.js';
import { Administrateur } from './entites/administrateur.entity.js';
import { Role } from './entites/role.entity.js';
import { Utilisateur } from './entites/utilisateur.entity.js';
import { Session } from './entites/session.entity.js';
import { MotsDePasseService } from './mots-de-passe.service.js';
import { SessionsService } from './sessions.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Utilisateur, Administrateur, Role, Session]),
  ],
  controllers: [AuthClientController, AuthAdminController],
  providers: [
    MotsDePasseService,
    SessionsService,
    AuthClientService,
    AuthAdminService,
    // Garde global : toutes les routes de l'API passent par lui.
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [SessionsService, MotsDePasseService],
})
export class AuthModule {}
