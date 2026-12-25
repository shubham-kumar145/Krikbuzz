import { overs } from '../../shared/scoring.ts';
import { nameOf, team } from '../../shared/teams.ts';
import type { Ball } from '../../shared/types.ts';
export const howShort = (b: Ball) => ({
  title: `Wicket! ${nameOf(b.wicket!.out)} is out`,
  body: `${team(b.batting).name} ${b.score.runs}/${b.score.wickets} in ${overs(b.score.legal)} overs. Bowler: ${nameOf(b.bowler)}.`,
});
