import {useEffect,useState} from 'react';
import {data} from './engine';
import {buildDiscoveryIndex,todayISO} from './discovery-model';
import {overviewMetrics} from './overview-metrics';

// Rebuilt when the dataset/module reloads, never on a pointer move.
export const controlMetrics=overviewMetrics(data);
export const discoveryIndex=buildDiscoveryIndex(data);
export function useLocalDate(){
 const [today,setToday]=useState(()=>todayISO());
 useEffect(()=>{const next=new Date();next.setHours(24,0,1,0);const timer=window.setTimeout(()=>setToday(todayISO()),next.getTime()-Date.now());return()=>clearTimeout(timer)},[today]);
 return today;
}
