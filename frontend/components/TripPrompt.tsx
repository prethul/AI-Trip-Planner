"use client";
import {useState,useEffect} from 'react'
import {Sparkles,ArrowUpRight} from 'lucide-react'
import {all,api,Plan,useUI,useText} from './core'
const examples=["4 travelers from Dhaka to Sajek, 3 days, ৳15,000","Amra 4 jon Dhaka theke Sajek jete chai, budget 15,000 taka, 3 diner tour.","ঢাকা থেকে শ্রীমঙ্গল, ২ জন, ৩ দিন, বাজেট ১০০০০ টাকা"]
type Details={origin?:string;destinations?:string[];days?:number;adults?:number;budget?:number}
function parse(text:string):Details{
 const q=text.toLowerCase().replace(/[০-৯]/g,c=>String(c.charCodeAt(0)-2534)).replace(/(\d),(?=\d{3})/g,'$1')
 const hits=all.flatMap(d=>{
 const names=[d.name.toLowerCase(),d.bn,...(d.id==='sajek-valley'?['sajek','সাজেক']:[])]
 const positions=names.map(x=>q.indexOf(x)).filter(i=>i>=0)
 return positions.length?[{id:d.id,i:Math.min(...positions)}]:[]
 }).sort((a,b)=>a.i-b.i).filter((x,i,a)=>i===0||x.i!==a[i-1].i)
 const origin=hits.length>1&&q.includes('from ')&&hits[0].i<q.indexOf('from ')?hits.pop()?.id:hits.length>1||/theke|থেকে|from /.test(q)?hits.shift()?.id:undefined
 return {origin,destinations:hits.map(x=>x.id).slice(0,5),days:Number(q.match(/(\d+)\s*(?:day|din|দিন)/)?.[1]),adults:Number(q.match(/(\d+)\s*(?:jon|জন|people|friends|travell?ers|adults)/)?.[1]),budget:Number(q.match(/(?:budget|টাকা বাজেট|বাজেট|৳|bdt)\s*[:৳]?\s*(\d+)/)?.[1]||q.match(/(\d+)\s*(?:taka|টাকা|bdt)/)?.[1])}
}
export default function TripPrompt({plan,review}:{plan:Plan;review:(p:Plan)=>void}){
 const {ai,bn}=useUI(),t=useText(),[i,cycle]=useState(0),[q,set]=useState(""),[busy,wait]=useState(false),[error,msg]=useState("")
 useEffect(()=>{if(matchMedia('(prefers-reduced-motion: reduce)').matches||q)return;const id=setInterval(()=>cycle(v=>(v+1)%examples.length),6500);return ()=>clearInterval(id)},[q])
 async function submit(){
 if(!q.trim()){set(examples[bn?2:i]);return}
 msg("");wait(true)
 try{
 const details=ai?await api<Details>("/ai/interpret",{text:q}):parse(q)
 const {origin,destinations,days,adults,budget}=details
 if(!origin&&!destinations?.length&&!days&&!adults&&!budget)throw Error(t("Try a destination, traveler count, days or budget.","গন্তব্য, ভ্রমণকারী, দিন বা বাজেট লিখুন।"))
 const date=new Date(plan.start+"T00:00:00Z")
 if(days)date.setUTCDate(date.getUTCDate()+days-1)
 review({...plan,origin:origin||plan.origin,destinations:destinations?.length?destinations:plan.destinations,adults:adults||plan.adults,budget:budget||plan.budget,end:days?date.toISOString().slice(0,10):plan.end})
 }catch(e){msg((e as Error).message)}finally{wait(false)}
 }
 return <><form className="ask-strip" onSubmit={e=>{e.preventDefault();submit()}}><b><Sparkles size={18}/><span>{t("Describe your trip","ভ্রমণের কথা লিখুন")}</span></b><input aria-label="Describe your trip" value={q} maxLength={750} onChange={e=>set(e.target.value)} placeholder={examples[bn?2:i]}/><button aria-label="Review trip request" disabled={busy}><span>{busy?t('Reading…','পড়ছি…'):t('Review plan','পরিকল্পনা দেখুন')}</span><ArrowUpRight size={18}/></button></form>{error&&<p className="warn" role="alert">{error}</p>}</>
}
