import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  AdminOnly,
  ClientConnecte,
  ClientOnly,
  ExigePermission,
  Public,
} from '../auth/decorateurs.js';
import type { Utilisateur } from '../auth/entites/utilisateur.entity.js';
import { Commande } from '../commandes/entites/commande.entity.js';
import { type ContexteJournal, Journaliser } from '../journal/journaliser.js';
import { detailModeration } from '../journal/regles.js';
import { Avis } from './entites/avis.entity.js';
import { AvisService } from './avis.service.js';
import {
  AvisAccueilDto,
  AvisAdminDto,
  AvisProduitDto,
  AvisRequeteDto,
  DonnerAvisDto,
  EtatAvisDto,
  ModererAvisDto,
  PageAvisDto,
} from './dto/avis.dto.js';

/** Identifiant d'avis : un nombre ; sinon l'avis n'existe pas (404). */
const IdAvis = new ParseIntPipe({
  exceptionFactory: () =>
    new NotFoundException(
      "Avis introuvable : l'identifiant doit être un nombre.",
    ),
});

/** « Avis de Awa K. (CMD-031226-004) » */
const libelleAvis = (auteur: string, reference: string) =>
  `Avis de ${auteur} (${reference})`;

/** Avis renvoyé par l'action. */
const avisRenvoye = ({ reponse }: ContexteJournal<AvisAdminDto>) => ({
  type: 'avis' as const,
  id: reponse?.id,
  libelle: reponse && libelleAvis(reponse.auteur, reponse.commande.reference),
});

@ApiTags('Avis')
@Controller('avis')
export class AvisController {
  constructor(private readonly avis: AvisService) {}

  /** Avis choisis par l'admin pour l'accueil, et la note moyenne des avis publiés. */
  @Public()
  @Get()
  accueil(): Promise<AvisAccueilDto> {
    return this.avis.accueil();
  }

  /** Avis publiés des commandes qui contiennent ce produit, et leur note moyenne. */
  @Public()
  @Get('produits/:id')
  duProduit(@Param('id') id: string): Promise<AvisProduitDto> {
    return this.avis.duProduit(id);
  }
}

/** Avis du client connecté, un par commande livrée. */
@ApiTags('Avis (client)')
@ApiCookieAuth('client')
@ClientOnly()
@Controller('me/commandes/:id/avis')
export class AvisClientController {
  constructor(private readonly avis: AvisService) {}

  /** Son avis sur la commande (ou pourquoi il ne peut pas encore en donner) ; 404 pour la commande d'un autre compte. */
  @Get()
  lire(
    @ClientConnecte() client: Utilisateur,
    @Param('id') id: string,
  ): Promise<EtatAvisDto> {
    return this.avis.etat(client.id, id);
  }

  /** Donne son avis sur une commande livrée, une seule fois (409 sinon). Il attend la validation de la boutique. */
  @Post()
  @Journaliser('avis.donne', {
    avant: async ({ params }, dataSource) =>
      (
        await dataSource
          .getRepository(Commande)
          .findOne({ where: { id: params.id }, select: { reference: true } })
      )?.reference,
    cible: ({ params, avant }) => ({
      type: 'commande',
      id: params.id,
      libelle: avant,
    }),
    detail: ({ corps }) =>
      typeof corps?.note === 'number' ? `${corps.note} sur 5` : undefined,
  })
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  donner(
    @ClientConnecte() client: Utilisateur,
    @Param('id') id: string,
    @Body() dto: DonnerAvisDto,
  ): Promise<EtatAvisDto> {
    return this.avis.donner(client.id, id, dto);
  }
}

@ApiTags('Avis (admin)')
@ApiCookieAuth('admin')
@AdminOnly()
@ExigePermission('avis.consulter')
@Controller('admin/avis')
export class AdminAvisController {
  constructor(private readonly avis: AvisService) {}

  /** Avis du plus récent au plus ancien, filtrés par statut, avec le nombre de chaque statut. */
  @Get()
  lister(@Query() requete: AvisRequeteDto): Promise<PageAvisDto> {
    return this.avis.lister(requete);
  }

  /**
   * Publie, masque ou remet en attente un avis, et le met sur l'accueil ou l'en retire
   * (409 pour un avis non publié, ou quand l'accueil en compte déjà 6).
   */
  @Patch(':id')
  @ExigePermission('avis.moderer')
  @Journaliser<AvisAdminDto>('avis.modere', {
    cible: avisRenvoye,
    detail: ({ corps }) => detailModeration(corps),
  })
  moderer(
    @Param('id', IdAvis) id: number,
    @Body() dto: ModererAvisDto,
  ): Promise<AvisAdminDto> {
    return this.avis.moderer(id, dto);
  }

  @Delete(':id')
  @ExigePermission('avis.supprimer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Journaliser('avis.supprime', {
    avant: async ({ params }, dataSource) => {
      const avis = await dataSource.getRepository(Avis).findOne({
        where: { id: Number(params.id) },
        relations: { commande: true },
      });
      return avis
        ? libelleAvis(avis.auteur, avis.commande.reference)
        : undefined;
    },
    cible: ({ avant }) => ({ type: 'avis', libelle: avant }),
  })
  supprimer(@Param('id', IdAvis) id: number): Promise<void> {
    return this.avis.supprimer(id);
  }
}
