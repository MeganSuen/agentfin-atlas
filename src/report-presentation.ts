import type {ReportView} from './assistant-contract';

export function presentOperatingSections(plan:ReportView['plan']){
  const {title,note}=plan.figure;
  const tracks=plan.figure.tracks.filter(track=>track.steps.some(step=>step.trim()));
  const services=plan.services.filter(row=>row.some(cell=>cell.trim()));
  return {
    figure:{title,tracks,note:tracks.length>0||note?.trim()?note:undefined},
    services,
    decision:services.length>0||plan.decision.trim()?plan.decision:'现有证据不足，暂无法提出具体业务建议。',
  };
}

export function presentVisitQuestions(visit:ReportView['visit']){
  return {
    questions:visit.questions.filter(([,question])=>question.trim()),
    emptyNote:'现有证据不足，暂无法列出具体拜访问题。',
  };
}
