import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { Administrateur } from '../auth/entites/administrateur.entity.js';
import { Role } from '../auth/entites/role.entity.js';
import { AdminEquipeController } from './admin-equipe.controller.js';
import { AdminRolesController } from './admin-roles.controller.js';
import { EquipeService } from './equipe.service.js';
import { RolesService } from './roles.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Administrateur, Role]), AuthModule],
  controllers: [AdminRolesController, AdminEquipeController],
  providers: [EquipeService, RolesService],
})
export class EquipeModule {}
