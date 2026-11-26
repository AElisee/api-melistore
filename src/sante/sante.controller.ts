import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorateurs.js';
import { SanteService, type EtatSante } from './sante.service.js';

@ApiTags('Santé')
@Controller('sante')
export class SanteController {
  constructor(private readonly santeService: SanteService) {}

  /** Vérifie que l'API tourne et que la base de données répond. */
  @Public()
  @Get()
  verifier(): Promise<EtatSante> {
    return this.santeService.verifier();
  }
}
