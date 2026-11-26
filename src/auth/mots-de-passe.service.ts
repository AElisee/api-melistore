import { Injectable } from '@nestjs/common';
import argon2 from 'argon2';

@Injectable()
export class MotsDePasseService {
  /** Hachage factice : vérifié quand l'e-mail est inconnu, pour que la durée de réponse ne le trahisse pas. */
  private hachageFactice?: Promise<string>;

  hacher(motDePasse: string): Promise<string> {
    return argon2.hash(motDePasse, { type: argon2.argon2id });
  }

  async verifier(hachage: string | null, motDePasse: string): Promise<boolean> {
    if (!hachage) {
      this.hachageFactice ??= this.hacher('mot-de-passe-factice');
      await argon2.verify(await this.hachageFactice, motDePasse);
      return false;
    }
    return argon2.verify(hachage, motDePasse);
  }
}
