import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMikeEvidenceDatabasePorts} from './mike-evidence-hyperdrive.mjs';

const env = {MIKE_EVIDENCE_REGISTRAR_DB: {connectionString: 'register'},
  MIKE_EVIDENCE_FINISHER_DB: {connectionString: 'finish'}};

test('Mike database ports verify isolated sessions and close even on permission failure', async () => {
  const operations = [];
  let expanded = false;
  const ports = makeMikeEvidenceDatabasePorts(env, connection => {
    const register = connection === 'register';
    const sql = async (strings, ...values) => {
      if (strings[0].includes('current_user')) {
        return [{login: register ? 'alpha_v2_mike_registrar_hd' : 'alpha_v2_mike_finisher_hd',
          can_register: register, can_finish: !register || expanded, can_mutate_tables: false}];
      }
      operations.push([connection, ...values]);
      return ['ok'];
    };
    sql.end = async () => operations.push(['closed', connection]);
    return sql;
  });
  assert.deepEqual(await ports.registerSql`register ${'8019'}`, ['ok']);
  assert.deepEqual(await ports.finishSql`finish ${'8020'}`, ['ok']);
  expanded = true;
  await assert.rejects(ports.registerSql`register ${'8020'}`, /capability mismatch/);
  assert.deepEqual(operations, [['register', '8019'], ['closed', 'register'],
    ['finish', '8020'], ['closed', 'finish'], ['closed', 'register']]);
  assert.throws(() => makeMikeEvidenceDatabasePorts({...env,
    MIKE_EVIDENCE_FINISHER_DB: env.MIKE_EVIDENCE_REGISTRAR_DB}, () => {}), /Separate/);
});
