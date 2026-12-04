import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { Administrateur } from '../auth/entites/administrateur.entity.js';
import { AdminEquipeController } from './admin-equipe.controller.js';
import { EquipeService } from './equipe.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Administrateur]), AuthModule],
  controllers: [AdminEquipeController],
  providers: [EquipeService],
})
export class EquipeModule {}
