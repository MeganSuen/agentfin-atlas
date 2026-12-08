import type {ReactNode} from 'react';
import type {ReportFigure,ReportRow,ReportView} from './assistant-contract';
import {presentOperatingSections,presentVisitQuestions} from './report-presentation';

function ReportTable({headers,rows}:{headers:ReportRow;rows:ReportRow[]}) {
  return <table><thead><tr>{headers.map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{rows.map(([title,detail,action],i)=><tr key={i}><td>{title}</td><td>{detail}</td><td>{action}</td></tr>)}</tbody></table>;
}
function Figure({figure}:{figure:ReportFigure}) {
  return <figure className="ar-figure"><figcaption>{figure.title}</figcaption>
    {figure.tracks.map(track=><div className="ar-track" key={track.label}><b>{track.label}</b>
      <div>{track.steps.map((label,i)=><span key={i} className={track.highlight===i?'ar-highlight':undefined}>{label}</span>)}</div>
    </div>)}{figure.note&&<div className="ar-figure-note">{figure.note}</div>}</figure>;
}
export function ReportPages({report,wrap=(page)=>page}:{report:ReportView;wrap?:(page:ReactNode)=>ReactNode}){
  const {figure,services,decision}=presentOperatingSections(report.plan);
  const {questions,emptyNote}=presentVisitQuestions(report.visit);
  const page=(number:number,title:string,contents:ReactNode)=>wrap(
    <article className="ar-sheet" aria-label={'报告第'+number+'页'}>
      <div className="ar-content">
        <header>AgentFin Atlas{report.simulation&&<span>案例模拟</span>}</header>
        <h1>{title}</h1><p className="ar-subtitle">{report.region}　｜　{report.title}</p>
        {contents}
      </div>
      <footer>— {number} —</footer>
    </article>);
  return <>
      {page(1,'客户经营行动方案',<>
        <p className="ar-callout"><b>经营重点：</b>{report.plan.focus}</p>
        <h2>一、经营分析</h2>{report.plan.analysis.map((line,i)=><p key={i}>{line}</p>)}
        {figure.tracks.length>0?<Figure figure={figure}/>:figure.note&&<p>{figure.note}</p>}
        <h2>二、重点业务及推进建议</h2>
        {services.length>0&&<ReportTable headers={['经营方向','业务判断','具体推进']} rows={services}/>}
        <p className="ar-decision">{decision}</p>
        <h2>三、营销推进安排</h2><ol>{report.plan.actions.map((item,i)=><li key={i}>{item}</li>)}</ol>
      </>)}
      {page(2,'拜访问题清单',<>
        <p className="ar-callout"><b>访前准备：</b>{report.visit.preparation}</p>
        <h2>一、重点沟通事项</h2>
        {questions.length>0?<ReportTable headers={['沟通对象','拜访问题','拟推进事项']} rows={questions}/>:<p>{emptyNote}</p>}
        <div className="ar-outcome"><h2>二、本次拜访拟取得的成果</h2><p>{report.visit.outcome}</p></div>
        <h2>三、拜访记录</h2>{report.visit.records.map((line,i)=><div className="ar-record" key={i}>{line}</div>)}
      </>)}
  </>;
}
