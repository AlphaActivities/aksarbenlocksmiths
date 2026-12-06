import {readFile,writeFile} from 'node:fs/promises';
import {prepareAssignmentDraft} from './assignment-intake-draft.mjs';

// Offline draft interface. No credentials, network, registration or execution.
const [input,output,...extra]=process.argv.slice(2);
if(!input||!output||extra.length)throw Error('Usage: node assignment-intake-cli.mjs input.json draft.json');
const source=JSON.parse(await readFile(input,'utf8'));
const draft=prepareAssignmentDraft(source);
await writeFile(output,JSON.stringify(draft,null,2)+'\n',{flag:'wx',mode:0o600});
process.stdout.write(JSON.stringify({status:draft.status,authorizationRequired:true,batchId:draft.manifest.batchId,positions:draft.manifest.tasks.length})+'\n');
