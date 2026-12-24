import {WorkflowEntrypoint} from 'cloudflare:workers';
import {makeMikeStandingMigrationWorkflow} from './mike-standing-migration-workflow.review.mjs';

// Compiled as a separately reviewed module; not installed or registered here.
export const MikeStandingMigrationReview=makeMikeStandingMigrationWorkflow({WorkflowEntrypoint});
