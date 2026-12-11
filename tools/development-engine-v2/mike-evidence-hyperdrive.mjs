// Keep the two capability connections separate and verify each session before use.
export function makeMikeEvidenceDatabasePorts(env, postgres) {
  if (typeof postgres !== 'function') throw Error('Private PostgreSQL driver required');
  const registrar = env?.MIKE_EVIDENCE_REGISTRAR_DB?.connectionString;
  const finisher = env?.MIKE_EVIDENCE_FINISHER_DB?.connectionString;
  if (!registrar || !finisher || registrar === finisher) throw Error('Separate Mike evidence connections required');

  function query(connection, role, register) {
    return async (strings, ...values) => {
      const sql = postgres(connection, {max: 1, prepare: false, fetch_types: false, connect_timeout: 10});
      try {
        const [permissions] = await sql`
          select current_user::text as login,
           has_function_privilege(current_user, 'engine_v2.command_center_register_mike_evidence(text,text,text)', 'EXECUTE') as can_register,
           has_function_privilege(current_user, 'engine_v2.command_center_finish_mike_evidence(text,text,text,text,uuid)', 'EXECUTE') as can_finish,
           has_table_privilege(current_user, 'engine_v2.command_center_8019_execution', 'INSERT, UPDATE, DELETE') or
           has_table_privilege(current_user, 'engine_v2.command_center_8019_completion', 'INSERT, UPDATE, DELETE') as can_mutate_tables
        `;
        if (permissions?.login !== role || permissions.can_register !== register ||
            permissions.can_finish !== !register || permissions.can_mutate_tables !== false) {
          throw Error('Mike evidence database capability mismatch');
        }
        return await sql(strings, ...values);
      } finally {
        await sql.end({timeout: 5});
      }
    };
  }
  return {
    registerSql: query(registrar, 'alpha_v2_mike_registrar_hd', true),
    finishSql: query(finisher, 'alpha_v2_mike_finisher_hd', false)
  };
}
