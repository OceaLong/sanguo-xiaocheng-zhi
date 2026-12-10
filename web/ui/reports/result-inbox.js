import {guideBattle} from '../map/first-march.js';

export function pendingResults(w){
  return w.reports.filter(r=>r.battle && (r.resultPending || r.orderUnread)).map(r=>r.id).reverse();
}
export function acknowledgeReport(w,id){
  const r=w.reports.find(x=>x.id===id);
  if(!r)return;
  delete r.orderUnread;
  delete r.resultPending;
  if(guideBattle(w)?.id===id)w.firstMarch.active=false;
}
export function selectReport(ui,id){
  Object.assign(ui,{tab:'report',report:id,reportTab:'overview',reportStatKind:'officers',reportFrame:0,playback:null});
}
export function offerBattleResults(session,ui){
  const w=session.state.world;
  const preview=ui.tab==='map' && ui.fieldPanel==='preview' && ui.orderPreview;
  const recruiting=ui.tab==='recruit' && ui.recruitReceipt;
  if(ui.playback || ui.dialog || preview || recruiting || (ui.tab==='report' && ui.report!=null))return;
  const ids=pendingResults(w).filter(id=>!ui.deferredResults?.includes(id));
  if(!ids.length)return;
  const origin=ui.tab;
  session.act(state=>acknowledgeReport(state.world,ids[0]));
  ui.resultBatch=ids;
  ui.resultOrigin=origin;
  selectReport(ui,ids[0]);
}
export function resultSequence(w,ui){
  const live=new Set(w.reports.filter(r=>r.battle).map(r=>r.id));
  return [...new Set([...(ui.resultBatch||[ui.report]),...pendingResults(w)])].filter(id=>live.has(id));
}
export function closeResult(ui,w,tab){
  ui.deferredResults=pendingResults(w);
  Object.assign(ui,{tab:tab||ui.resultOrigin||'report',report:null,resultOrigin:null,resultBatch:null,playback:null});
}
