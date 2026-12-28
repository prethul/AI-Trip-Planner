"use client"
import {useState,useRef,useEffect} from "react"
import {useQuery} from "@tanstack/react-query"
import {ChevronLeft,ChevronRight,X,Star} from 'lucide-react'
import {api,Place} from './core'
export type Listing={
 id:string;displayName:{text:string};formattedAddress:string;googleMapsUri:string;websiteUri?:string;rating?:number;userRatingCount?:number;nationalPhoneNumber?:string;currentOpeningHours?:{openNow:boolean};attributions?:{provider:string;providerUri:string}[];
 location?:{latitude:number;longitude:number};photos?:{name:string;authorAttributions?:{displayName:string;uri:string}[]}[];parkingOptions?:Record<string,boolean>;accessibilityOptions?:{wheelchairAccessibleEntrance?:boolean}
}
function Photo({item,expanded=false}:{item:Listing;expanded?:boolean}){
 const [index,set]=useState(0)
 const photos=item.photos||[],image=photos[index]
 const {data,isPending}=useQuery({queryKey:["place-photo",image?.name],enabled:!!image,queryFn:()=>api<string|null>('/places/photo',{name:image.name}),gcTime:0})
 if(!image)return null
 return <figure className="hotel-image">{data?<><img src={data} alt={item.displayName.text}/><figcaption>{image.authorAttributions?.map(a=><a key={a.uri} href={a.uri} target="_blank" rel="noreferrer">{a.displayName}</a>)}</figcaption></>:isPending?<div className="skeleton"/>:"Photo unavailable"}
 {expanded&&photos.length>1&&<div className="photo-buttons"><button aria-label="Previous hotel photo" onClick={()=>set((index+photos.length-1)%photos.length)}><ChevronLeft/></button><button aria-label="Next hotel photo" onClick={()=>set((index+1)%photos.length)}><ChevronRight/></button></div>}</figure>
}
export function ListingInfo({item:x,center,hotels,expanded=false}:{item:Listing;center:Place;hotels:boolean;expanded?:boolean}){
 const km=x.location&&111.195*Math.hypot(x.location.latitude-center.lat,(x.location.longitude-center.lon)*Math.cos(center.lat*Math.PI/180))
 return <><Photo key={x.id} item={x} expanded={expanded}/><h3>{x.displayName.text}</h3><p>{x.formattedAddress}</p>
 {x.rating&&<b className="flex gap-2 items-center"><Star size={16} color="#c78521" fill="#e5a34b"/>{x.rating} ({x.userRatingCount})</b>}
 {km!==undefined&&<p>~{km.toFixed(1)} km from {center.name} · straight line</p>}
 <div>{Object.values(x.parkingOptions||{}).some(Boolean)&&"Parking · "}{x.accessibilityOptions?.wheelchairAccessibleEntrance&&"Accessible entrance · "}{x.currentOpeningHours?.openNow&&"Open now"}</div>
 {hotels&&<p>Rates and availability require confirmation.</p>}
 {x.nationalPhoneNumber&&<a href={"tel:"+x.nationalPhoneNumber.replace(/[^0-9+]/g,'')}>{x.nationalPhoneNumber}</a>}
 <div className="flex gap-4"><a href={x.googleMapsUri}>Google Maps ↗</a>{x.websiteUri?.startsWith("https://")&&<a href={x.websiteUri}>Website ↗</a>}</div>
 {x.attributions?.map(a=><a key={a.provider} href={a.providerUri}>{a.provider}</a>)}</>
}
export function ListingModal({item,center,hotels,close}:{item:Listing;center:Place;hotels:boolean;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{ref.current?.showModal()},[])
 return <dialog ref={ref} onClose={close}><div className="stack"><div className="row"><small>Google Maps</small><button aria-label="Close details" onClick={close}><X/></button></div><ListingInfo item={item} center={center} hotels={hotels} expanded/></div></dialog>
}
