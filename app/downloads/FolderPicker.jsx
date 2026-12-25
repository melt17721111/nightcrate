// Where a pasted link is saved, and what happens to the file once it is down (state/link-folder.js).
// The drives on top, the folders of the one open below them, then the choice of what to do with the
// file. Not everything a link names installs: a payload, a save or a zip of loose files is kept, or
// unzipped, in the folder picked here. It opens where the choice puts the file (store-folder.js): an
// archive that unzips in Nightcrate's extracted folder, anything kept as it is in its files folder,
// the easy place to find them again. Circle goes up a folder, and closes at the top of a drive.

import '../assets/Inter-Regular.ttf';
import {useEffect,useMemo,useRef,useState} from 'react';
import {FileSystem,FocusScope,ScrollView,Text,View} from '@ps5-react/core';
import {useT} from '../i18n/index.js';
import {driveName,freeBytes,storageRoots} from '../state/downloads.js';
import {formatOf} from '../state/link-download.js';
import {checkFolder,choicesFor,extractedFolder,filesFolder,folderNameInput,kindOf,parentOf,rootOf,subfolders} from '../state/link-folder.js';
import {useNavActions} from '../state/nav.jsx';
import {formatBytes} from '../state/size.js';
import {Button2} from '../ui/Button.jsx';
import {FocusRing} from '../ui/FocusRing.jsx';
import {Icon} from '../ui/Icon.jsx';
import {colors} from '../ui/colors.js';
import {URLDialog} from './URLDialog.jsx';

const FONT='Inter-Regular';
const mark=(on,label)=>`${on?'●  ':''}${label}`;

function FolderRow({icon,label,onPress,focusKey}) {
  return <View focusKey={focusKey} onPress={onPress} style={state=>[{height:58,flexDirection:'row',alignItems:'center',gap:14,borderRadius:12,paddingHorizontal:16,backgroundColor:colors.surface2},state.focused?{backgroundColor:colors.surface3}:null]}>
    <FocusRing/>
    <Icon name={icon} size={22} color={colors.muted}/>
    <Text style={{flex:1,fontFamily:FONT,fontSize:22,color:colors.fg,numberOfLines:1,ellipsizeMode:'tail'}}>{label}</Text>
  </View>;
}

// What the "when it finishes" choice says, by what the file is (link-folder.js kindOf).
function afterLabel(t,choice,kind) {
  if(choice==='install')return t(`folder.after.install.${kind}`);
  return t(`folder.after.${choice}`);
}

// The line under the choice: where an image really goes, and that an archive is removed once it unzips.
function afterHint(t,choice,kind,root) {
  if(choice==='keep')return t('folder.hint.keep');
  if(kind==='image')return t('folder.hint.image',{path:`${root}/homebrew/`});
  if(kind==='archive')return t(choice==='unzip'?'folder.hint.unzip':'folder.hint.archiveInstall');
  if(kind==='file')return t('folder.hint.file');
  return t('folder.hint.package');
}

export function FolderPicker({filename,initialRoot,onPick,onClose}) {
  const t=useT(),{focusLater}=useNavActions();
  const [roots]=useState(()=>storageRoots());
  const kind=kindOf(formatOf(filename));
  const choices=useMemo(()=>choicesFor(formatOf(filename)),[filename]);
  // Where a choice puts the file on the drive Settings names: an archive that unzips goes to
  // Nightcrate's extracted folder, anything kept as it is to its files folder. Made when needed.
  const startFor=choice=>{
    const drive=roots.includes(initialRoot)?initialRoot:roots[0];
    const folder=kind==='archive'&&choice!=='keep'?extractedFolder(drive):filesFolder(drive);
    try{if(!FileSystem.exists(folder))FileSystem.mkdir(folder,{recursive:true});return folder;}
    catch{return drive;}
  };
  const [path,setPath]=useState(()=>startFor(choices[0]));
  const [after,setAfter]=useState(choices[0]);
  // Until the user opens a folder, the picker follows the choice; then the folder is theirs.
  const moved=useRef(false);
  const keepFocus=useRef(false);
  const [naming,setNaming]=useState(false);
  const [version,setVersion]=useState(0);
  const [error,setError]=useState('');
  const opened=useRef(false);
  const root=rootOf(path,roots);
  const parent=parentOf(path,roots);
  const listing=useMemo(()=>{
    try{return {folders:subfolders(FileSystem,path),failed:false};}
    catch{return {folders:[],failed:true};}
  },[path,version]);
  const free=root?freeBytes(root):null;
  // The first view starts on Save here; a folder opened after it starts on its first row.
  useEffect(()=>{
    if(!opened.current){opened.current=true;focusLater('folder:save');return;}
    if(keepFocus.current){keepFocus.current=false;return;}
    focusLater(listing.folders.length?'folder:row:0':parent?'folder:up':'folder:save');
  },[path]);
  const open=next=>{moved.current=true;setError('');setPath(next);};
  // A choice moves the picker to its own folder, the focus staying on the choice.
  const choose=choice=>{
    setAfter(choice);
    if(moved.current)return;
    const next=startFor(choice);
    if(next!==path){keepFocus.current=true;setError('');setPath(next);}
  };
  const back=()=>{
    if(naming)return true;
    if(parent)open(parent);else onClose();
    return true;
  };
  const save=()=>{
    setError('');
    let picked;
    try{picked=checkFolder(path,roots);}
    catch{setError(t('folder.noDrive'));return;}
    try{
      onPick({...picked,after});
    }catch(failure){setError(failure.message);}
  };
  const create=value=>{
    let name;
    try{name=folderNameInput(value);}
    catch{throw new Error(t('folder.badName'));}
    const next=`${path}/${name}`;
    if(FileSystem.exists(next))throw new Error(t('folder.exists'));
    FileSystem.mkdir(next,{recursive:true});
    setVersion(value2=>value2+1);
    open(next);
  };
  return <>
    <FocusScope trap autoFocus inert={naming} onBack={back} onAction={()=>true}>
      <View style={{position:'absolute',top:0,right:0,bottom:0,left:0,zIndex:50,alignItems:'center',justifyContent:'center',backgroundColor:'#000000f2'}}>
        <View style={{width:1380,gap:16,borderRadius:18,borderWidth:2,borderColor:colors.line,backgroundColor:colors.surface,padding:44}}>
          <Text style={{fontFamily:FONT,fontSize:34,lineHeight:44,fontWeight:600,color:colors.fg}}>{t('folder.title')}</Text>
          <Text style={{fontFamily:FONT,fontSize:20,lineHeight:28,color:colors.muted,numberOfLines:1,ellipsizeMode:'middle'}}>{filename}</Text>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
            {roots.map(item=><Button2 key={item} icon="hardDrive" label={mark(item===root,driveName(item))} focusKey={`folder:drive:${item}`} onPress={()=>open(item)}/>)}
          </View>
          <Text style={{fontFamily:FONT,fontSize:22,lineHeight:30,color:colors.fg,numberOfLines:1,ellipsizeMode:'head'}}>
            {free==null?`${path}/`:t('folder.where',{path:`${path}/`,free:formatBytes(free)})}
          </Text>
          <ScrollView style={{height:320}}>
            <View style={{gap:6,paddingBottom:6}}>
              {parent?<FolderRow icon="chevronUp" label={t('folder.up')} focusKey="folder:up" onPress={()=>open(parent)}/>:null}
              {listing.folders.map((name,index)=><FolderRow key={name} icon="folder" label={name} focusKey={`folder:row:${index}`} onPress={()=>open(`${path}/${name}`)}/>)}
              {!listing.folders.length?<Text style={{fontFamily:FONT,fontSize:20,lineHeight:28,color:colors.subtle,paddingHorizontal:16,paddingVertical:12}}>{t(listing.failed?'folder.unreadable':'folder.empty')}</Text>:null}
            </View>
          </ScrollView>
          <Text style={{fontFamily:FONT,fontSize:20,fontWeight:600,letterSpacing:1,color:colors.subtle}}>{t('folder.after')}</Text>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
            {choices.map(choice=><Button2 key={choice} label={mark(choice===after,afterLabel(t,choice,kind))} focusKey={`folder:after:${choice}`} onPress={()=>choose(choice)}/>)}
          </View>
          <Text style={{fontFamily:FONT,fontSize:19,lineHeight:27,color:colors.muted}}>{afterHint(t,after,kind,root)}</Text>
          {error?<Text style={{fontFamily:FONT,fontSize:20,lineHeight:28,color:colors.warn,numberOfLines:3,ellipsizeMode:'tail'}}>{error}</Text>:null}
          <View style={{flexDirection:'row',gap:16,paddingTop:6}}>
            <Button2 variant="primary" halo={false} label={t('folder.save')} focusKey="folder:save" onPress={save}/>
            <Button2 icon="folder" label={t('folder.new')} focusKey="folder:new" onPress={()=>{setError('');setNaming(true);}}/>
            <Button2 variant="outline" label={t('add.cancel')} focusKey="folder:cancel" onPress={onClose}/>
          </View>
        </View>
      </View>
    </FocusScope>
    {naming?<URLDialog title={t('folder.newTitle')} detail={t('folder.newBody',{path:`${path}/`})} initial="" confirm={t('folder.create')} submit={create} onClose={()=>setNaming(false)}/>:null}
  </>;
}
