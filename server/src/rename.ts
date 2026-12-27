// The teams were renamed. Saved match titles, results and summaries still have the old names, so this changes them once.
import { matches, meta, summaries } from './db.ts';
import { TEAMS } from '../../shared/teams.ts';

const OLD: Record<string, string> = {
  rnh: 'Ranchi Hornbills',
  gom: 'Goa Marlins',
  jpf: 'Jaipur Falcons',
  kcs: 'Kochi Stingrays',
  ngm: 'Nagpur Meteors',
  ssl: 'Shimla Snow Leopards',
  vnt: 'Varanasi Torches',
  gwb: 'Guwahati Bisons',
};
const VERSION = 2;

/** Replaces every old name inside a text field, in the database itself (one update per collection). */
const swap = (input: unknown) =>
  TEAMS.reduce<unknown>((acc, t) => ({ $replaceAll: { input: acc, find: OLD[t.id], replacement: t.name } }), input);
const text = (field: string) => ({
  $cond: [{ $eq: [{ $type: `$${field}` }, 'string'] }, swap(`$${field}`), `$${field}`],
});

export async function renameTeams() {
  const done = await meta.findOne({ _id: 'teamNames' });
  if ((done?.v as number | undefined) === VERSION) return;
  await matches.updateMany({}, [{ $set: { title: text('title'), result: text('result') } }]);
  await summaries.updateMany({}, [
    {
      $set: {
        text: text('text'),
        highlights: {
          $map: {
            input: { $ifNull: ['$highlights', []] },
            as: 'h',
            in: { $mergeObjects: ['$$h', { title: swap('$$h.title') }] },
          },
        },
      },
    },
  ]);
  await meta.updateOne({ _id: 'teamNames' }, { $set: { v: VERSION } }, { upsert: true });
  console.log('Team names in saved matches were updated.');
}
