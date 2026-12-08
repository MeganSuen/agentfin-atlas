import payload from './payload';
import productRelations from './research-product-relations';
import {type Store} from './schema';import {validateStore} from './store';
export const data=payload as unknown as Store;export const queries=validateStore(data,productRelations);export const layers=data.layers,layerMap=Object.fromEntries(layers.map(l=>[l.id,l]));
export * from './schema';export * from './store';export * from './layout';export * from './navigation';
