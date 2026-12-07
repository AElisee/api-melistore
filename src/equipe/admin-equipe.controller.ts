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
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  AdminConnecte,
  AdminOnly,
  ExigePermission,
} from '../auth/decorateurs.js';
import { Administrateur } from '../auth/entites/administrateur.entity.js';
import { Journaliser, nomAvant } from '../journal/journaliser.js';
import {
  CreerMembreDto,
  MembreDto,
  ModifierMembreDto,
  ReinitialisationMotDePasseDto,
} from './dto/equipe.dto.js';
import { EquipeService } from './equipe.service.js';
import { detailModificationMembre, listePermissions } from './regles.js';

/** `:id` entier ; 404 sinon, comme un membre inconnu. */
const IdMembre = new ParseIntPipe({
  exceptionFactory: () =>
    new NotFoundException(
      "Membre introuvable : l'identifiant doit être un nombre.",
    ),
});

/**
 * Membres de l'équipe (comptes de l'espace admin) et leurs permissions. Seul le propriétaire touche
 * à son compte (nom et e-mail), personne ne change ses propres permissions ni son propre état, et
 * personne n'accorde ni ne retire une permission qu'il n'a pas (403).
 */
@ApiTags('Équipe (admin)')
@ApiCookieAuth('admin')
@AdminOnly()
@ExigePermission('equipe.consulter')
@Controller('admin/equipe')
export class AdminEquipeController {
  constructor(private readonly equipe: EquipeService) {}

  /** Tous les membres : le propriétaire d'abord, puis les actifs, puis les suspendus. */
  @Get()
  lister(): Promise<MembreDto[]> {
    return this.equipe.lister();
  }

  /**
   * Ajoute un membre avec son mot de passe de première connexion (409 si l'e-mail est pris, 403 pour
   * une permission que l'auteur n'a pas).
   */
  @Post()
  @ExigePermission('equipe.ajouter')
  @Journaliser<MembreDto>('membre.ajoute', {
    cible: ({ reponse }) => ({
      type: 'membre',
      id: reponse?.id,
      libelle: reponse?.nom,
    }),
    detail: ({ reponse }) =>
      [
        reponse?.role && `Rôle : ${reponse.role.nom}`,
        `Permissions : ${listePermissions(reponse?.permissions)}`,
      ]
        .filter(Boolean)
        .join(' · '),
  })
  creer(
    @AdminConnecte() acteur: Administrateur,
    @Body() dto: CreerMembreDto,
  ): Promise<MembreDto> {
    return this.equipe.creer(acteur, dto);
  }

  /** Nom, rôle, e-mail, permissions, suspension (`actif: false`) ou réactivation. */
  @Patch(':id')
  @ExigePermission('equipe.modifier')
  @Journaliser<MembreDto>('membre.modifie', {
    cible: ({ reponse }) => ({
      type: 'membre',
      id: reponse?.id,
      libelle: reponse?.nom,
    }),
    detail: ({ corps }) => detailModificationMembre(corps),
  })
  modifier(
    @AdminConnecte() acteur: Administrateur,
    @Param('id', IdMembre) id: number,
    @Body() dto: ModifierMembreDto,
  ): Promise<MembreDto> {
    return this.equipe.modifier(acteur, id, dto);
  }

  /** Donne un nouveau mot de passe au membre (à lui transmettre) et ferme ses sessions. */
  @Post(':id/mot-de-passe')
  @ExigePermission('equipe.modifier')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Journaliser('membre.mot-de-passe', {
    avant: nomAvant(Administrateur),
    cible: ({ params, avant }) => ({
      type: 'membre',
      id: params.id,
      libelle: avant,
    }),
  })
  reinitialiserMotDePasse(
    @AdminConnecte() acteur: Administrateur,
    @Param('id', IdMembre) id: number,
    @Body() dto: ReinitialisationMotDePasseDto,
  ): Promise<void> {
    return this.equipe.reinitialiserMotDePasse(acteur, id, dto);
  }

  /** Supprime le compte ; le journal garde son nom sur ses actions passées. */
  @Delete(':id')
  @ExigePermission('equipe.supprimer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Journaliser('membre.supprime', {
    avant: nomAvant(Administrateur),
    cible: ({ avant }) => ({ type: 'membre', libelle: avant }),
  })
  supprimer(
    @AdminConnecte() acteur: Administrateur,
    @Param('id', IdMembre) id: number,
  ): Promise<void> {
    return this.equipe.supprimer(acteur, id);
  }
}
