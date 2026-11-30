// Salva partidas como JSON em data/saves.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { migrateState } from './engine/state.js';

const ID_RE = /^[0-9a-f-]{36}$/;

export function createStore(dir) {
  const file = (id) => {
    if (!ID_RE.test(id)) throw new Error('id inválido');
    return path.join(dir, `${id}.json`);
  };
  return {
    async save(state) {
      await mkdir(dir, { recursive: true });
      await writeFile(file(state.id), JSON.stringify(state, null, 2));
    },
    async load(id) {
      try {
        return migrateState(JSON.parse(await readFile(file(id), 'utf8')));
      } catch (err) {
        if (err.code === 'ENOENT' || err.message === 'id inválido') return null;
        throw err;
      }
    },
  };
}
