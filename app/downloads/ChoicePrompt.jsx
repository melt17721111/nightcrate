// When a download finishes, Nightcrate asks what to do with the file (download-queue.js decide): install
// it, unzip it (an archive), or keep it in the folder it downloaded to. One file at a time, in the order
// they finished, over whatever screen is open. Later leaves it waiting: its row on the Downloads page and
// its page's button ask again. A file already waiting when Nightcrate starts is asked about there only.

import '../assets/Inter-Regular.ttf';
import {useEffect,useState} from 'react';
import {FocusScope,Text,View} from '@ps5-react/core';
import {useT} from '../i18n/index.js';
import {downloadQueue} from '../state/downloads.js';
import {kindOf} from '../state/link-folder.js';
import {useNavActions} from '../state/nav.jsx';
import {Button2} from '../ui/Button.jsx';
import {colors} from '../ui/colors.js';

const FONT='Inter-Regular';
const later=new Set();
let wake=()=>{};

/** Asks again about a file waiting for the user's choice, after Later or from another launch. */
export function askAbout(id) {
  later.delete(id);
  wake();
}

const waitingOf=jobs=>jobs.filter(job=>job.state==='choice-required');
// The queue reports every progress tick: the prompt redraws only when what waits, or its error, changes.
const sameWaiting=(a,b)=>a.length===b.length&&a.every((job,index)=>job.id===b[index].id&&job.error===b[index].error);
const pathOf=job=>String(job.downloadDestination||job.artifact?.destination||'');
const folderOf=job=>pathOf(job).replace(/\/[^/]*$/,'')+'/';

export function ChoicePrompt() {
  const t=useT(),{focusLater}=useNavActions();
  const [waiting,setWaiting]=useState([]);
  const [,setTick]=useState(0);
  const [error,setError]=useState('');
  useEffect(()=>{
    wake=()=>setTick(count=>count+1);
    let started=false;
    let stop;
    try{
      stop=downloadQueue().subscribe(jobs=>{
        const list=waitingOf(jobs);
        if(!started){started=true;for(const job of list)later.add(job.id);}
        setWaiting(previous=>sameWaiting(previous,list)?previous:list);
      });
    }catch{stop=undefined;}
    return ()=>{wake=()=>{};if(stop)stop();};
  },[]);
  const job=waiting.find(item=>!later.has(item.id));
  const choices=job?(Array.isArray(job.choices)&&job.choices.length?job.choices:['install','keep']):[];
  const preferred=job?(choices.includes(job.release?.suggested)?job.release.suggested:choices[0]):null;
  useEffect(()=>{
    setError('');
    if(job)focusLater(`choice:${preferred}`);
  },[job?job.id:null]);
  if(!job)return null;
  const kind=kindOf(job.inspected||job.release?.format);
  const decide=choice=>{
    setError('');
    try{
      void Promise.resolve(downloadQueue().decide(job.id,choice)).catch(caught=>setError(caught.message));
    }catch(caught){setError(caught.message);}
  };
  const postpone=()=>{later.add(job.id);setTick(count=>count+1);return true;};
  const problem=job.error||error;
  return <FocusScope trap autoFocus onBack={postpone} onAction={()=>true}>
    <View style={{position:'absolute',top:0,right:0,bottom:0,left:0,zIndex:60,alignItems:'center',justifyContent:'center',backgroundColor:'#000000f2'}}>
      <View style={{width:1180,gap:18,borderRadius:18,borderWidth:2,borderColor:colors.line,backgroundColor:colors.surface,padding:44}}>
        <Text style={{fontFamily:FONT,fontSize:34,lineHeight:44,fontWeight:600,color:colors.fg}}>{t('choice.title')}</Text>
        <Text style={{fontFamily:FONT,fontSize:24,lineHeight:34,color:colors.fg,numberOfLines:2,ellipsizeMode:'tail'}}>{job.title}</Text>
        <Text style={{fontFamily:FONT,fontSize:20,lineHeight:28,color:colors.muted,numberOfLines:1,ellipsizeMode:'head'}}>{pathOf(job)}</Text>
        <Text style={{fontFamily:FONT,fontSize:21,lineHeight:30,color:colors.muted}}>{t(`choice.body.${kind}`,{folder:folderOf(job)})}</Text>
        {problem?<Text style={{fontFamily:FONT,fontSize:20,lineHeight:28,color:colors.warn,numberOfLines:3,ellipsizeMode:'tail'}}>{problem}</Text>:null}
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:16,paddingTop:6}}>
          {choices.map(choice=><Button2 key={choice} variant={choice===preferred?'primary':'secondary'} halo={false}
            label={t(choice==='install'?`choice.install.${kind}`:`choice.${choice}`)} focusKey={`choice:${choice}`} onPress={()=>decide(choice)}/>)}
          <Button2 variant="outline" label={t('choice.later')} focusKey="choice:later" onPress={postpone}/>
        </View>
      </View>
    </View>
  </FocusScope>;
}
