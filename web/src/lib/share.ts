// Makes a picture of the score (1200 x 630, the size link previews use) and shares it, or downloads it.
import { MAX_BALLS, overs, targetOf, winChance, type Card } from '../../../shared/scoring.ts';
import { team, isAlways } from '../../../shared/teams.ts';
import type { MatchInfo } from '../../../shared/types.ts';

export async function scoreImage(match: MatchInfo, card: Card): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 630;
  const g = c.getContext('2d')!,
    font = (w: number, s: number, f = '"Big Shoulders Display", sans-serif') => `${w} ${s}px ${f}`;
  await document.fonts?.load(font(800, 60)).catch(() => {});
  g.fillStyle = '#0f3b2b';
  g.fillRect(0, 0, 1200, 630);
  g.fillStyle = '#13472f';
  for (let i = 0; i < 12; i += 2) g.fillRect(0, i * 52.5, 1200, 52.5);
  g.fillStyle = '#f6efd9';
  g.font = font(800, 44);
  g.fillText('Krikbuzz Live', 60, 86);
  g.fillStyle = '#bcd3bf';
  g.font = font(500, 26, 'Hind, sans-serif');
  g.fillText(
    isAlways(match.id) ? `Simulated match, ${match.venue}` : `${match.season ?? ''} ${match.stage}, ${match.venue}`,
    60,
    126,
  );
  card.innings.forEach((i, k) => {
    const y = 230 + k * 130,
      T = team(i.batting);
    g.fillStyle = T.colors[0];
    g.fillRect(60, y - 62, 18, 80);
    g.fillStyle = '#f6efd9';
    g.font = font(800, 64);
    g.fillText(T.name, 100, y);
    g.textAlign = 'right';
    g.font = font(800, 96);
    g.fillText(`${i.runs}/${i.wickets}`, 1000, y + 8);
    g.font = font(600, 34);
    g.fillStyle = '#bcd3bf';
    g.fillText(`(${overs(i.legal)})`, 1140, y + 6);
    g.textAlign = 'left';
  });
  const inn = card.innings.at(-1),
    target = targetOf(card),
    chance = winChance(card),
    A = team(card.innings[0]?.batting ?? match.teams[0]!),
    B = team(card.innings[0]?.bowling ?? match.teams[1]!);
  const line = card.done
    ? (match.result ?? 'Match over')
    : inn?.no === 2 && target !== null
      ? `${team(inn.batting).short} need ${target - inn.runs} from ${MAX_BALLS - inn.legal} balls`
      : 'Live now';
  g.fillStyle = '#ffd45e';
  g.font = font(700, 40);
  g.fillText(line, 60, 500);
  if (!card.done) {
    g.fillStyle = A.colors[0];
    g.fillRect(60, 535, 10.8 * chance, 22);
    g.fillStyle = B.colors[0];
    g.fillRect(60 + 10.8 * chance, 535, 1080 - 10.8 * chance, 22);
    g.fillStyle = '#f6efd9';
    g.font = font(600, 26, 'Hind, sans-serif');
    g.fillText(`Win chance: ${A.short} ${chance}%   ${B.short} ${100 - chance}%`, 60, 600);
  }
  return new Promise((ok, bad) =>
    c.toBlob((b) => (b ? ok(b) : bad(new Error('Could not make the picture'))), 'image/png'),
  );
}

/** Opens the phone's share sheet with the picture, or downloads it where sharing files is not possible. */
export async function shareScore(match: MatchInfo, card: Card): Promise<'shared' | 'saved'> {
  const blob = await scoreImage(match, card),
    file = new File([blob], 'krikbuzz-score.png', { type: 'image/png' });
  const text = `${card.innings.map((i) => `${team(i.batting).short} ${i.runs}/${i.wickets} (${overs(i.legal)})`).join(' vs ')} on Krikbuzz Live`;
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Krikbuzz Live', text, url: location.href });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'shared';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'saved';
}
