import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminParametresController } from './admin-parametres.controller.js';
import { ImageBoutique } from './entites/image-boutique.entity.js';
import { Parametres } from './entites/parametres.entity.js';
import { ParametresController } from './parametres.controller.js';
import { ParametresService } from './parametres.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Parametres, ImageBoutique])],
  controllers: [ParametresController, AdminParametresController],
  providers: [ParametresService],
})
export class ParametresModule {}
