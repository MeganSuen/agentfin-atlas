import {strToU8,zipSync} from 'fflate';
import type {ReportView} from './assistant-contract';
import {reportView} from './report-delivery';
import {presentOperatingSections,presentVisitQuestions} from './report-presentation';

const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels='http://schemas.openxmlformats.org/package/2006/relationships';
const type='application/vnd.openxmlformats-officedocument.wordprocessingml';
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
const width=10318;
const maxHeight=14900;
export class ReportLayoutError extends Error {}

type TextStyle={size?:number;color?:string;bold?:boolean;line?:number;after?:number;before?:number;center?:boolean;pageBreak?:boolean};
const font='<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Microsoft YaHei" w:cs="Arial" w:hint="eastAsia"/>';
const run=(s:string,o:TextStyle={})=>'<w:r><w:rPr>'+font+'<w:sz w:val="'+(o.size??21)+'"/><w:szCs w:val="'+(o.size??21)+'"/>'+
  (o.bold?'<w:b/>':'')+'<w:color w:val="'+(o.color??'192C3F')+'"/><w:lang w:val="zh-CN" w:eastAsia="zh-CN"/></w:rPr>'+
  s.split(/\r\n|\r|\n/).map(v=>'<w:t xml:space="preserve">'+esc(v)+'</w:t>').join('<w:br/>')+'</w:r>';
const p=(s:string,o:TextStyle={})=>'<w:p><w:pPr>'+(o.pageBreak?'<w:pageBreakBefore/>':'')+
  '<w:spacing w:before="'+(o.before??0)+'" w:after="'+(o.after??60)+'" w:line="'+(o.line??284)+'" w:lineRule="atLeast"/>'+
  (o.center?'<w:jc w:val="center"/>':'')+'</w:pPr>'+run(s,o)+'</w:p>';
const heading=(s:string)=>p(s,{size:24,bold:true,color:'214768',line:328,before:130});
const colors={line:'C4D1DC',header:'EAF0F5',highlight:'EEE4D0',figure:'F1F5F8'};
type Cells={text:string;fill?:string;bold?:boolean;center?:boolean}[];

function documentPages(report:ReportView,compact:boolean){
  const after=compact?44:72,line=compact?259:280,padding=compact?48:66;
  let height=0;
  const estimated=(text:string,available:number,size:number)=>{
    const lines=text.split(/\r\n|\r|\n/).map(part=>{
      let length=0;
      for(const ch of part)length+=/^[\x20-\x7e]$/.test(ch)?(/[A-Z0-9]/.test(ch)?0.68:0.56):1;
      return Math.max(1,Math.ceil(length/(available/(size*10)*0.92)));
    });
    return lines.reduce((n,x)=>n+x,0);
  };
  const para=(text:string,style:TextStyle={})=>{
    height+=estimated(text,width,style.size??21)*(style.line??line)+(style.after??after)+(style.before??0);
    return p(text,{line,after,...style});
  };
  const section=(text:string)=>{
    height+=328+130+60;
    return heading(text);
  };
  const table=(rows:Cells[],cols:number[])=>{
    const gutter=94;
    const border=['top','left','bottom','right','insideH','insideV'].map(edge=>'<w:'+edge+' w:val="single" w:sz="6" w:color="'+colors.line+'"/>').join('');
    return '<w:tbl><w:tblPr><w:tblW w:w="'+width+'" w:type="dxa"/><w:tblBorders>'+border+'</w:tblBorders>'+
      '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="'+padding+'" w:type="dxa"/><w:bottom w:w="'+padding+
      '" w:type="dxa"/><w:left w:w="'+gutter+'" w:type="dxa"/><w:right w:w="'+gutter+'" w:type="dxa"/></w:tblCellMar></w:tblPr>'+
      '<w:tblGrid>'+cols.map(n=>'<w:gridCol w:w="'+n+'"/>').join('')+'</w:tblGrid>'+
      rows.map(cells=>{
        height+=Math.max(...cells.map((cell,i)=>estimated(cell.text,cols[i]-gutter*2,20)))*(line-5)+2*padding+17;
        return '<w:tr><w:trPr><w:cantSplit/></w:trPr>'+cells.map((cell,i)=>
          '<w:tc><w:tcPr><w:tcW w:w="'+cols[i]+'" w:type="dxa"/>'+
          (cell.fill?'<w:shd w:val="clear" w:fill="'+cell.fill+'"/>':'')+'<w:vAlign w:val="center"/></w:tcPr>'+
          p(cell.text,{size:20,line:line-5,after:0,bold:cell.bold,center:cell.center})+'</w:tc>').join('')+'</w:tr>';
      }).join('')+'</w:tbl>';
  };
  const headingRow=(names:string[])=>names.map(text=>({text,bold:true,fill:colors.header}));
  const dataRows=(values:string[][])=>values.map(row=>row.map((text,i)=>({text,bold:i===0})));
  const subtitle=()=>para(report.region+'　｜　'+report.title,{size:19,color:'52677D',center:true,after:154});
  const title=(text:string,pageBreak=false)=>para(text,{size:34,bold:true,color:'173D5E',center:true,line:430,after:132,pageBreak});
  const {plan,visit}=report;
  const {figure:chart,services,decision}=presentOperatingSections(plan);
  const {questions,emptyNote}=presentVisitQuestions(visit);
  const figure=()=>{
    const {tracks,note,title}=chart;
    let output=tracks.length?para(title,{bold:true,color:'214768',before:90}):'';
    for(const track of tracks){
      const c=(width-1698)/track.steps.length;
      const cols=[1698,...track.steps.map((_,i)=>Math.round((i+1)*c)-Math.round(i*c))];
      output+=table([[{text:track.label,bold:true,fill:colors.header},
        ...track.steps.map((text,i)=>({text:(i?'›  ':'')+text,bold:i===track.highlight,
          fill:i===track.highlight?colors.highlight:colors.figure,center:true}))]],cols);
    }
    if(note!==undefined)output+=para(note,{size:20,color:'40566A',before:50});
    return output;
  };
  let first=title('客户经营行动方案')+subtitle()+para('经营重点：'+plan.focus,{bold:true,color:'214768'})+
    section('一、经营分析')+plan.analysis.map(text=>para(text)).join('')+figure()+
    section('二、重点业务及推进建议')+
    (services.length?table([headingRow(['经营方向','业务判断','具体推进']),...dataRows(services)],[2070,4458,3790]):'')+
    para(decision,{before:112})+section('三、营销推进安排')+
    plan.actions.map((text,i)=>para(String(i+1)+'．'+text)).join('');
  const fitsFirst=height<=maxHeight;
  height=0;
  first+=title('拜访问题清单',true)+subtitle()+para('访前准备：'+visit.preparation,{bold:true,color:'214768'})+
    section('一、重点沟通事项')+(questions.length?
      table([headingRow(['沟通对象','拜访问题','拟推进事项']),...dataRows(questions)],[2110,5418,2790]):para(emptyNote))+
    section('二、本次拜访拟取得的成果')+para(visit.outcome)+section('三、拜访记录')+
    visit.records.map(text=>{
      height+=estimated(text,width,21)*line+224;
      return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="5" w:space="5" w:color="'+colors.line+'"/></w:pBdr>'+
        '<w:spacing w:before="80" w:after="144" w:line="'+line+'" w:lineRule="atLeast"/></w:pPr>'+run(text,{color:'40566A'})+'</w:p>';
    }).join('');
  return fitsFirst&&height<=maxHeight?first:null;
}

export function wordBytes(value:ReportView){
  const report=reportView(value);
  const body=documentPages(report,false)??documentPages(report,true);
  if(!body)throw new ReportLayoutError('本份报告超出两页 Word 可用版面，网页报告仍可查看。');
  const header=p('AgentFin Atlas'+(report.simulation?'　案例模拟':''),{bold:true,color:'173D5E',line:255,after:0});
  const footer='<w:p><w:pPr><w:jc w:val="center"/></w:pPr>'+run('— ',{size:18})+
    '<w:fldSimple w:instr=" PAGE ">'+run('1',{size:18})+'</w:fldSimple>'+run(' —',{size:18})+'</w:p>';
  const document=xml+'<w:document xmlns:w="'+ns+'" xmlns:r="'+rel+'"><w:body>'+body+
    '<w:sectPr><w:headerReference w:type="default" r:id="rId1"/><w:footerReference w:type="default" r:id="rId2"/>'+
    '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1020" w:right="794" w:bottom="794" w:left="794" w:header="415" w:footer="440" w:gutter="0"/>'+
    '</w:sectPr></w:body></w:document>';
  const overrides=[['document','document.main'],['header1','header'],['footer1','footer'],['fontTable','fontTable']];
  const files={
    '[Content_Types].xml':xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
      overrides.map(([file,kind])=>'<Override PartName="/word/'+file+'.xml" ContentType="'+type+'.'+kind+'+xml"/>').join('')+'</Types>',
    '_rels/.rels':xml+'<Relationships xmlns="'+rels+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/_rels/document.xml.rels':xml+'<Relationships xmlns="'+rels+'"><Relationship Id="rId1" Type="'+rel+'/header" Target="header1.xml"/>'+
      '<Relationship Id="rId2" Type="'+rel+'/footer" Target="footer1.xml"/>'+
      '<Relationship Id="rId3" Type="'+rel+'/fontTable" Target="fontTable.xml"/></Relationships>',
    'word/document.xml':document,
    'word/header1.xml':xml+'<w:hdr xmlns:w="'+ns+'">'+header+'</w:hdr>',
    'word/footer1.xml':xml+'<w:ftr xmlns:w="'+ns+'">'+footer+'</w:ftr>',
    'word/fontTable.xml':xml+'<w:fonts xmlns:w="'+ns+'"><w:font w:name="Microsoft YaHei"><w:altName w:val="STHeiti SC"/>'+
      '<w:family w:val="swiss"/><w:pitch w:val="variable"/></w:font></w:fonts>',
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([name,contents])=>[name,strToU8(contents)])),{level:6});
}
