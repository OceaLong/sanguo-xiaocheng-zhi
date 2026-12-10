// Translate the existing command descriptions to a native control model. The
// template is inert: its images, CSS and layout are never displayed or loaded.
const clean=value=>String(value??'').replace(/\s+/g,' ').trim();
const ignore='img,svg,canvas,style,script,[hidden],[aria-hidden="true"],.screen-reader,.field-shade';
const formSelectors={
  'data-report-search':'搜索军报',
  'data-manual-search':'检索战法',
  'data-officer-search':'检索武将',
  'data-atlas-coordinate':'定位'
};
function content(node){
  if(node.nodeType===3)return clean(node.textContent);
  if(node.nodeType!==1 || node.matches(ignore))return '';
  return [...node.childNodes].map(content).filter(Boolean).join(' ');
}
function valueLabel(el){
  const label=el.closest('label');
  if(!label)return el.getAttribute('aria-label')||el.getAttribute('placeholder')||'';
  return clean([...label.childNodes].filter(n=>n!==el).map(content).join(' '));
}
export function nativeSections(html,handlers,opened,dispatch,formAction,rerender) {
  const template=document.createElement('template');
  template.innerHTML=html;
  const sections=[];
  let section={title:'',rows:[]};
  const add=row=>section.rows.push(row);
  function heading(title){
    if(section.rows.length)sections.push(section);
    section={title,rows:[]};
  }
  const text=str=>{if(clean(str))add({kind:'text',label:clean(str)});};
  function register(key,fn){
    let id=key,n=1;
    while(handlers.has(id))id=key+'#'+(++n);
    handlers.set(id,fn);return id;
  }
  function control(el){
    const d={...el.dataset}, action=d.act;
    const key=action+'|'+Object.entries(d).filter(([k])=>k!=='act').map(([k,v])=>k+'='+v).join('&');
    let label=el.getAttribute('aria-label')||el.getAttribute('title')||'';
    const disabled=el.disabled || el.getAttribute('aria-disabled')==='true';
    const active=el.getAttribute('aria-pressed')==='true'||el.getAttribute('aria-selected')==='true'||el.classList.contains('active');
    if(el.tagName==='SELECT'){
      const choices=[...el.options].map(o=>({value:o.value,label:clean(o.textContent),disabled:o.disabled||!!o.closest('optgroup[disabled]')}));
      const id=register(key,value=>{
        if(!disabled && choices.some(c=>c.value===String(value)&&!c.disabled))dispatch({dataset:d,value:String(value)});
      });
      add({kind:'select',id,command:action,args:d,label:valueLabel(el)||label||'选择项目',value:el.value,choices,active,disabled});
      return;
    }
    const primary=el.querySelector('strong,b');
    const first=primary?content(primary):'';
    const described=el.getAttribute('aria-label');
    const full=content(el);
    label=described || first || full || label;
    const detail=label===full?'':primary?clean(full.replace(first,'')):full;
    const id=register(key,()=>{if(!disabled)dispatch({dataset:d,value:el.value});});
    add({kind:'action',id,command:action,args:d,label,detail,active,disabled});
  }
  let groupNumber=0;
  function walk(el){
    if(el.nodeType===3){text(el.textContent);return;}
    if(el.nodeType!==1 || el.matches(ignore))return;
    const tag=el.tagName;
    if(tag==='FORM'){
      const form=Object.keys(formSelectors).find(k=>el.hasAttribute(k));
      if(!form)return;
      if(form==='data-atlas-coordinate'){
        const id=register(form,val=>{
          const match=/^\s*[（(]?\s*(\d+)\s*[,，、\s]\s*(\d+)\s*[)）]?\s*$/.exec(String(val??''));
          formAction(form,{x:match?.[1],y:match?.[2]});
        });
        add({kind:'input',label:'坐标定位',placeholder:'横坐标, 纵坐标',id,value:'',inputType:'text',submit:true});
        return;
      }
      let buffer={};
      const inputs=[...el.querySelectorAll('input')];
      for(const input of inputs){
        buffer[input.name]=input.value;
        const id=register(form+':'+input.name,val=>{
          buffer[input.name]=String(val??'').slice(0,100);
          if(inputs.length===1)formAction(form,buffer);
        });
        add({kind:'input',label:input.getAttribute('aria-label')||valueLabel(input)||formSelectors[form],id,
          placeholder:input.placeholder,value:input.value,inputType:input.type,submit:inputs.length===1});
      }
      if(inputs.length>1){
        const id=register(form+':submit',()=>formAction(form,buffer));
        add({kind:'action',id,label:formSelectors[form]});
      }
      return;
    }
    if(tag==='DETAILS'){
      const summary=el.querySelector(':scope > summary');
      if(!summary)return;
      if(summary.dataset.act){control(summary);if(!el.open)return;}
      else{
        const label=content(summary),key='details:'+ ++groupNumber+':'+label;
        const active=opened.has(key)?opened.get(key):el.open;
        const id=register(key,()=>{opened.set(key,!active);rerender();});
        add({kind:'action',id,label,active,detail:active?'收起':'展开'});
        if(!active)return;
      }
      for(const child of el.children)if(child!==summary)walk(child);
      return;
    }
    if(el.dataset.act){control(el);return;}
    if(tag==='TIME' && el.hasAttribute('data-until')){
      const at=Number(el.dataset.until);
      if(Number.isFinite(at))add({kind:'countdown',at,label:content(el)});
      else text(content(el));
      return;
    }
    if(/^H[1-5]$/.test(tag)){heading(content(el));return;}
    if(tag==='INPUT' || tag==='BUTTON' || tag==='OPTION')return;
    if(tag==='TABLE'){
      if(el.tHead?.rows.length===1 && !el.querySelector('[data-act],details,input,button')){
        const columns=[...el.tHead.rows[0].cells].map(content);
        const cells=[...el.tBodies].flatMap(b=>[...b.rows].map(tr=>[...tr.cells].map(content)));
        if(columns.length && cells.length){add({kind:'table',columns,cells});return;}
      }
      for(const tr of el.rows){
        if(tr.querySelector('[data-act],details')){for(const cell of tr.cells)walk(cell);}
        else text([...tr.cells].map(content).join('　·　'));
      }return;
    }
    if(tag==='LABEL' && el.querySelector('select[data-act]')){
      walk(el.querySelector('select[data-act]'));return;
    }
    if(!el.querySelector('h1,h2,h3,h4,h5,[data-act],form,details,table,button,input,label,li,p,section,article,div,time[data-until]')){
      text(content(el));return;
    }
    for(const child of el.childNodes)walk(child);
  }
  for(const child of template.content.childNodes)walk(child);
  if(section.rows.length)sections.push(section);
  return sections;
}
