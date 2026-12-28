"use client"
import {useState} from "react"
import {useQuery} from "@tanstack/react-query"
import {Plan,api,get} from "./core"
import {ServiceMap} from "./ServiceMap"
import {GeoMap} from "./Home"
export function TripMap({plan}:{plan:Plan}){
 const [index,pick]=useState(-1),stops=[plan.origin,...plan.destinations,plan.origin],origin=stops[index],destination=stops[index+1]
 const {data,isPending}=useQuery({queryKey:["road",origin,destination],enabled:index>=0,queryFn:()=>api<{data:{routes?:{distanceMeters:number;duration:string;polyline?:{encodedPolyline:string}}[]}}|null>("/maps/routes",{origin,destination,mode:"DRIVE"}),gcTime:0})
 const route=data?.data.routes?.[0]
 return <div className="trip-map"><label>Route preview<select value={index} onChange={e=>pick(+e.target.value)}><option value="-1">All trip stops</option>{stops.slice(1).map((id,i)=><option key={i} value={i}>{get(stops[i]).name} → {get(id).name}</option>)}</select></label>
 {index===-1?<GeoMap ids={stops.slice(0,-1)}/>:<><ServiceMap dest={destination} origin={origin} results={[]} line={route?.polyline?.encodedPolyline}/>{isPending?"Checking route…":route?<p>Google Maps · driving · {route.distanceMeters/1000} km · {Math.ceil(parseInt(route.duration)/60)} min</p>:"Road route unavailable"}</>}</div>
}
