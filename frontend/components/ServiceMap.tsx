"use client"
import {useRef,useEffect,useState} from "react"
import {get,nearest} from "./core"
import {GeoMap} from "./Home"
import type {Listing} from "./Listing"
import {setOptions,importLibrary} from "@googlemaps/js-api-loader"
const key=process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
if(key&&typeof window!=="undefined")setOptions({key,v:"weekly"})
export function ServiceMap({dest,origin,results,select,choose,line}:{dest:string;origin?:string;results:Listing[];select?:(item:Listing)=>void;choose?:(id:string)=>void;line?:string}){
 const element=useRef<HTMLDivElement>(null),[failed,fail]=useState(false)
 const points=JSON.stringify(results.map(x=>[x.id,x.location,x.displayName.text]))
 const actions=useRef({select,choose,results})
 useEffect(()=>{actions.current={select,choose,results}})
 useEffect(()=>{
 if(!key||failed)return
 let active=true,map:google.maps.Map|undefined
 const markers:google.maps.marker.AdvancedMarkerElement[]=[]
 async function draw(){
 const [{Map},{AdvancedMarkerElement}]=await Promise.all([importLibrary("maps"),importLibrary("marker")])
 if(!element.current||!active)return
 const d=get(dest)
 const view=new Map(element.current,{mapId:process.env.NEXT_PUBLIC_GOOGLE_MAP_ID||"DEMO_MAP_ID",center:{lat:d.lat,lng:d.lon},zoom:12,mapTypeControl:false,streetViewControl:false})
 map=view
 const bounds=new google.maps.LatLngBounds()
 function pin(lat:number,lng:number,title:string,item?:Listing){
 const marker=new AdvancedMarkerElement({map:view,position:{lat,lng},title})
 markers.push(marker);bounds.extend({lat,lng})
 if(item)marker.addListener("click",()=>actions.current.select?.(item))
 }
 pin(d.lat,d.lon,d.name)
 if(origin){const o=get(origin);pin(o.lat,o.lon,o.name)}
 for(const x of actions.current.results)if(x.location)pin(x.location.latitude,x.location.longitude,x.displayName.text,x)
 if(line){
 const {encoding}=await importLibrary("geometry")
 if(!active)return
 const path=encoding.decodePath(line)
 for(const point of path)bounds.extend(point)
 new google.maps.Polyline({map:view,path,strokeColor:"#065d45",strokeWeight:5})
 }
 if(markers.length>1)view.fitBounds(bounds,40)
 if(actions.current.choose)view.addListener("click",(event:google.maps.MapMouseEvent)=>{if(event.latLng)actions.current.choose?.(nearest(event.latLng.lat(),event.latLng.lng()).id)})
 }
 draw().catch(()=>{if(active)fail(true)})
 return ()=>{active=false;for(const m of markers)m.map=null;if(map)google.maps.event.clearInstanceListeners(map)}
 },[dest,origin,points,line,failed])
 return <div className="service-map">{key&&!failed?<div ref={element} className="provider-map"/>:<GeoMap ids={origin?[origin,dest]:[dest]} onPick={choose}/>}
 <p>{choose?"Tap the map to search the nearest area. ":""}{(!key||failed)&&"Catalog locations only. Google markers and route lines unavailable."}</p></div>
}
