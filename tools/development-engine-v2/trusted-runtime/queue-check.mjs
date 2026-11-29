import postgres from 'postgres';
import { navigationGitHub } from './navigation-github.mjs';
import { inspectNavigationQueue } from './navigation-queue.mjs';

export async function verifyQueueConnection(binding) {
  const sql = postgres(binding.connectionString, { max: 1, fetch_types: false, connect_timeout: 10 });
  try {
    const [row] = await sql`
      select current_user as identity, status
      from engine_v2.queue_status(${'cfbef3fdb93ee1ca8aa7f9995c1f67839ab44217cf09119bd87e4856f62c847b'})
      /* alpha-v2-private-worker-queue-smoke */
    `;
    if (row?.identity !== 'alpha_v2_runner_login' || row.status !== 'verified') throw Error('Unexpected Alpha Dev queue status');
  } finally {
    await sql.end({ timeout: 3 });
  }
}

export async function checkNavigationQueue(binding, selection) {
  const sql = postgres(binding.connectionString, { max: 1, fetch_types: false, connect_timeout: 10 });
  try {
    return await inspectNavigationQueue(selection, {
      async queueStatus(requestId) {
        const [row] = await sql`select client,status,result_sha from engine_v2.queue_status(${requestId})`;
        return row;
      },
      github: navigationGitHub()
    });
  } finally {
    await sql.end({ timeout: 3 });
  }
}
