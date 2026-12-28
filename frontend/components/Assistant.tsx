"use client"
import {useEffect,useRef,useState} from "react"
import Link from "next/link"
import {Mic,Send,Square,Sparkles} from 'lucide-react'
import {headers,url,Plan,get,useText,useUI} from "./core"

type Recognition={lang:string;start:()=>void;stop:()=>void;onend:()=>void;onerror:()=>void;onresult:(e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void}
type Voice=typeof window&{SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition}
export function Assistant({plan,apply}:{plan?:Plan;apply?:(p:Plan)=>void}){
 const [text,set]=useState(""),[messages,add]=useState<string[]>([]),[proposal,offer]=useState<Plan>(),[busy,wait]=useState(false),[error,msg]=useState(""),[voice,enable]=useState(false),[listening,listen]=useState(false)
 const t=useText(),{ai,bn}=useUI(),record=useRef<Recognition|null>(null),controller=useRef<AbortController|null>(null)
 const place=plan?.destinations[0],name=place?get(place).name:"Bangladesh"
 useEffect(()=>{const w=window as Voice;enable(!!(w.SpeechRecognition||w.webkitSpeechRecognition));return()=>{record.current?.stop();controller.current?.abort()}},[])
 function dictate(){
  if(listening){record.current?.stop();return}
  const w=window as Voice,R=w.SpeechRecognition||w.webkitSpeechRecognition
  if(!R)return
  const mic=new R();record.current=mic;mic.lang=bn?"bn-BD":"en-US"
  mic.onresult=e=>set(e.results[0][0].transcript)
  mic.onerror=()=>msg("Voice input unavailable. Type your question instead.")
  mic.onend=()=>listen(false)
  mic.start();listen(true)
 }
 async function send(){
  if(!text.trim()||busy)return
  wait(true);offer(undefined);msg("")
  const next=[...messages,text]
  add([...next,""]);set("")
  controller.current=new AbortController()
  try{
   const res=await fetch(url+"/ai/chat/stream",{method:"POST",headers:await headers(),signal:controller.current.signal,body:JSON.stringify({question:[...messages.slice(-2),text].join("\n").slice(-1600),language:bn?"bn":"en",trip:plan})})
   if(!res.ok||!res.body)throw Error("The assistant is unavailable. Please try again.")
   let buffer="",reply=""
   const reader=res.body.pipeThrough(new TextDecoderStream()).getReader()
   while(true){
    const part=await reader.read();if(part.done)break
    const frames=(buffer+part.value).split("\n\n");buffer=frames.pop()!
    for(const frame of frames){
     const e=JSON.parse(frame.slice(6));if(e.error)throw Error(e.error)
     if(e.text){reply+=e.text;add([...next,reply])}
     if(plan&&(e.budget||e.adults))offer({...plan,budget:e.budget||plan.budget,adults:e.adults||plan.adults})
    }
   }
  }catch(e){if((e as Error).name!=="AbortError"){msg((e as Error).message);set(text)}}finally{wait(false)}
 }
 return <section className="panel stack concierge"><small><Sparkles size={17}/>VromonAI</small><h3>{t("Ask about ","জানুন · ")}{name}</h3>
 {!ai&&<p>{t("AI chat is offline. Use the planning tools below.","এআই চ্যাট অফলাইন। নিচের পরিকল্পনার টুল ব্যবহার করুন।")}</p>}
 {ai&&<div className="chips">{[t("What if it rains?","বৃষ্টি হলে কী করব?"),t("How can I spend less?","কীভাবে খরচ কমাব?"),t("What should I pack?","কী কী সঙ্গে নেব?")].map(q=><button key={q} onClick={()=>set(q)}>{q}</button>)}</div>}
 <div aria-live="polite">{messages.map((m,i)=><div className={i%2?"reply":"question"} key={i}>{m||(busy?"…":"")}</div>)}</div>
 {proposal&&apply&&<button onClick={()=>{apply(proposal);offer(undefined)}}>Apply ৳{proposal.budget} · {proposal.adults} adults</button>}
 {error&&<p role="alert">{error}</p>}
 {ai&&<form className="chat-field" onSubmit={e=>{e.preventDefault();send()}}><textarea aria-label="Message" rows={2} maxLength={1200} placeholder="English or বাংলা…" value={text} onChange={e=>set(e.target.value)}/>{voice&&<button type="button" onClick={dictate} aria-label="Voice input">{listening?<Square/>:<Mic/>}</button>}{busy?<button type="button" onClick={()=>controller.current?.abort()} aria-label="Stop response"><Square/></button>:<button aria-label="Send" disabled={!text.trim()}><Send/></button>}</form>}
 <div className="chips"><Link href={place?"/destinations/"+place:"/explore"}>{t("Explore","ঘুরে দেখুন")}</Link><Link href={place?"/hotels/"+place:"/planner"}>{place?t("Hotels","হোটেল"):t("Plan a trip","পরিকল্পনা করুন")}</Link><a href="https://bmd.gov.bd/" target="_blank" rel="noreferrer">BMD ↗</a></div></section>
}
