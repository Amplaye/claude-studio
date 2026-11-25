/* Claude Studio — l'ufficio in 3D: quanto e' alto il pavimento sotto un punto.
 *
 * La stanza ha due piani (vedi room.js, «due piani»): il soppalco in fondo, la
 * scala che ci sale, il piano di sotto davanti. La pianta e' piatta e non lo sa:
 * per lei il soppalco e' solo la fascia in cima. L'altezza la mette qui, una volta
 * per tutti — i mobili, la gente, le bestie, le targhette — da quello che room.js
 * dice del bordo del soppalco e della scala. Nessuna seconda pianta.
 *
 * Tutte le altezze del resto del 3D restano «dal pavimento su cui si sta»: il piano
 * di una scrivania, le mani, la testa. Si aggiunge `quota(x, y)` solo dove una cosa
 * viene messa nel mondo.
 */

/** Quanto e' alto il soppalco, in unita' di stanza: tre metri. */
export const SOPRA = 90;

/** Il pavimento sotto il punto (x, y) della pianta, in unita'. Sulla scala sale dritto, dal fondo al bordo. */
export function quota(x, y) {
  const R = window.ROOM;
  const S = R.SCALA;
  const bordo = R.SOPPALCO.y1;
  if (S && x >= S.x0 - 4 && x <= S.x1 + 4 && y > bordo) return y >= S.yb ? 0 : (SOPRA * (S.yb - y)) / (S.yb - bordo);
  return y < bordo ? SOPRA : 0;
}
