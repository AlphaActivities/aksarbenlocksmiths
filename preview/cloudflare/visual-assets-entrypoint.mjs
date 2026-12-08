import {WorkerEntrypoint} from 'cloudflare:workers';
import {assets} from './baseline/worker/assets.mjs';
import {visualAssetPaths} from './baseline/worker/visual-assets.mjs';
import {makePrivateVisualAssetService} from './visual-assets-service.mjs';

const visualAssets=Object.fromEntries(visualAssetPaths.map(path=>[path,assets[path]]));

// This named service binding has no public route and does not import CRM code.
export class PrivateVisualAssets extends WorkerEntrypoint {
 #service(){
  return makePrivateVisualAssetService({assets:visualAssets,metadata:this.env.ALPHA_VISUAL_VERSION});
 }
 readIdentity(){return this.#service().readIdentity()}
 readAsset(input){return this.#service().readAsset(input)}
}
