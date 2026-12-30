"use client";
import {useState,useEffect,useRef} from "react";
import Link from "next/link";
import {motion,useReducedMotion,useScroll,useTransform} from "motion/react";
import {ArrowRight,ArrowUpRight,ChevronLeft,ChevronRight,MapPin,Heart,Pause,Play,Search,Compass,X,Expand,Waves,Mountain,Leaf,Sailboat,Landmark,Trees,CalendarDays,Gem,LayoutGrid} from "lucide-react";
import {places,get,photos,areas,useText,useUI,Place,all} from "./core";
import Planner from "./Planner";
import Train from "./Train";
import dynamic from "next/dynamic";
export const GeoMap=dynamic(()=>import("./Map"),{ssr:false,loading:()=><div className="skeleton"/>})
const slides=["sajek-valley","tanguar-haor","srimangal","coxs-bazar"].map(get)
const featured=["kuakata","srimangal","tanguar-haor","coxs-bazar","sonargaon"].map(get)
const categories=[
 ["All","সব",LayoutGrid,""],
 ["Beaches","সমুদ্রসৈকত",Waves,"coxs-bazar kuakata saint-martins-island"],
 ["Mountains","পাহাড়",Mountain,"sajek-valley bandarban sitakunda"],
 ["Tea gardens","চা বাগান",Leaf,"srimangal sylhet"],
 ["Rivers & haors","নদী ও হাওর",Sailboat,"tanguar-haor rangamati kaptai nikli-haor jaflong"],
 ["History","ইতিহাস",Landmark,"sonargaon paharpur mahasthangarh bagerhat"],
 ["Forests","বন",Trees,"sundarbans ratargul"],
 ["Weekends","সপ্তাহান্ত",CalendarDays,"sonargaon srimangal kuakata"],
 ["Hidden gems","অচেনা গন্তব্য",Gem,"bisnakandi nikli-haor tanguar-haor"]
] as const
function matches(d:Place,i:number){return !i||categories[i][3].split(" ").includes(d.id)}
function Categories({value,onChange}:{value:number;onChange:(i:number)=>void}){
 const t=useText()
 return <div className="categories">{categories.map(([name,bn,Icon],i)=><button key={name} aria-pressed={value===i} onClick={()=>onChange(i)}><Icon size={17}/>{t(name,bn)}</button>)}</div>
}
export function Cards({items}:{items:Place[]}){
 const t=useText(),likes=useUI(s=>s.favorites),[preview,pick]=useState<Place>(),modal=useRef<HTMLDialogElement>(null)
 return <><div className="mosaic">{items.map((d)=>{
 const liked=likes.includes(d.id),district=get(d.parent!)
 return <article key={d.id} className={"postcard"+(photos[d.id]?"":" text-only")}>
 <Link href={"/destinations/"+d.id}>
 {photos[d.id]&&<img loading="lazy" src={["srimangal","sajek-valley","jaflong"].includes(d.id)?"/"+d.id+"-small.webp":photos[d.id]} alt={d.name} style={{viewTransitionName:"photo-"+d.id}}/>}
 <div className="card-words"><span><MapPin size={15}/>{t(district.name,district.bn)} · {d.kind||d.type}</span><h3>{t(d.name,d.bn)} <ArrowUpRight size={21}/></h3></div></Link>
 <button className="save-place" aria-label={"Favorite "+d.name} aria-pressed={liked} onClick={()=>{const favorites=liked?likes.filter(k=>k!==d.id):[...likes,d.id];localStorage.likes=JSON.stringify(favorites);useUI.setState({favorites})}}><Heart size={18} fill={liked?"#ffae74":"none"}/></button>
 {photos[d.id]&&<button className="enlarge" aria-label={"Preview "+d.name} onClick={()=>{pick(d);modal.current?.showModal()}}><Expand size={17}/></button>}</article>})}</div>
 <dialog ref={modal} className="preview">{preview&&<><img src={photos[preview.id]} alt={preview.name}/><button className="circle" aria-label="Close" onClick={()=>modal.current?.close()}><X/></button><Link href={"/destinations/"+preview.id}>{t(preview.name,preview.bn)} <ArrowUpRight/></Link></>}</dialog></>
}
export function Home(){
 const t=useText(),[i,set]=useState(0),[paused,pause]=useState(false),[category,filter]=useState(0),d=slides[i],reduce=useReducedMotion()
 const {scrollY}=useScroll(),y=useTransform(scrollY,[0,800],[0,110])
 const [selected,select]=useState("sajek-valley"),active=get(selected)
 useEffect(()=>{if(!reduce&&!paused){const timer=setTimeout(()=>set((i+1)%slides.length),13000);return ()=>clearTimeout(timer)}},[i,paused,reduce])
 return (<>
 <section className="cover">
 <motion.div className="backdrop-scene" style={{y:reduce?0:y}}>
 {slides.map((s,j)=><img key={s.id} className={i===j?"in-view":""} fetchPriority={j===0?"high":"low"} src={photos[s.id]} srcSet={["sajek-valley","srimangal"].includes(s.id)?"/"+s.id+"-small.webp 920w, "+photos[s.id]+" 1900w":undefined} sizes="100vw" alt={s.name} aria-hidden={j!==i} style={{objectPosition:s.id==="sajek-valley"?"center 76%":"center 64%",animationPlayState:paused?"paused":"running"}}/>)}
 </motion.div><div className="veil"/>
 <div className="wrap cover-inner">
 <div className="story">
 <div className="kicker"><span/>{t("Your AI travel companion","আপনার এআই ভ্রমণসঙ্গী")}</div>
 <h1>{t("Bangladesh is waiting.","বাংলাদেশ অপেক্ষায়।")}<br/><em>{t("Where will you go next?","এবার কোথায় যাবেন?")}</em></h1>
 <div className="hero-actions">
 <Link href="/planner" className="journey">{t("Plan My Journey","ভ্রমণ পরিকল্পনা করুন")}<ArrowRight size={19}/></Link>
 <Link href="/explore"><Compass size={19}/>{t("Explore Bangladesh","বাংলাদেশ ঘুরে দেখুন")}</Link></div>
 </div>
 <div className="gallery">
 <Link href={"/destinations/"+d.id} key={i}><MapPin size={17}/>{t(d.name,d.bn)}, {t(get(d.parent!).name,get(d.parent!).bn)}</Link>
 <div className="gallery-row">
 <button aria-label="Previous photo" onClick={()=>set((i+3)%4)}><ChevronLeft/></button>
 <b>0{i+1}</b><div className="slide-track">{slides.map((s,j)=><button key={j} aria-label={s.name} className={i===j?"current":""} onClick={()=>set(j)}/>)}</div><span>04</span>
 <button aria-label="Next photo" onClick={()=>set((i+1)%4)}><ChevronRight/></button>
 <button className="pause-motion" aria-label={paused?"Resume animations":"Pause animations"} onClick={()=>pause(!paused)}>{paused?<Play size={14}/>:<Pause size={14}/>}</button>
 </div></div>
 </div></section>
 <div className="wrap booking"><Planner quick/></div>
 <section className="wrap guide">
 <div className="row"><div><small>{t("The destination guide","গন্তব্য নির্দেশিকা")}</small><h2>{t("Explore Bangladesh","ঘুরে দেখুন বাংলাদেশ")}</h2></div>
 <Link href="/explore" className="more">{t("View all destinations","সব গন্তব্য")} <ArrowUpRight size={18}/></Link></div>
 <Categories value={category} onChange={filter}/>
 <Cards items={category?places.filter(d=>matches(d,category)):featured}/>
 </section>
 <div className="train-strip"><Train paused={paused}/></div>
      <section className="wrap collection">
        <small>{t("Trip ideas", "ভ্রমণের ধারণা")}</small>
        <h2>
          {t("Plan around your time and budget", "সময় ও বাজেট অনুযায়ী পরিকল্পনা")}
        </h2>
        <div className="ideas">
          {[
            [
              "student-trip",
              t("Student getaway", "ছাত্রছাত্রীদের ভ্রমণ"),
              t(
                "4 friends · 2 days · ৳8,000 group target",
                "৪ বন্ধু · ২ দিন · মোট বাজেট ৳৮,০০০",
              ),
              "/tea-small.webp",
            ],
            [
              "weekend-trip",
              t("A weekend by the sea", "সাগরপাড়ে ছুটি"),
              t("Cox’s Bazar · Friday to Saturday", "কক্সবাজার · শুক্র ও শনিবার"),
              photos["coxs-bazar"],
            ],
            [
              "tea-trip",
              t("Tea country escape", "চা বাগানে অবকাশ"),
              t("Srimangal · 3 days in nature", "শ্রীমঙ্গল · প্রকৃতিতে ৩ দিন"),
              photos.srimangal,
            ],
          ].map(([slug, name, detail, image]) => (
            <Link href={"/planner/" + slug} key={slug}>
              <img src={image} loading="lazy" alt="" />
              <div>
                <b>{name}</b>
                <p>{detail}</p>
              </div>
              <ArrowRight size={18} />
            </Link>
          ))}
        </div>
      </section>
      <motion.section
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        className="wrap collection"
      >
        <small>{t("Around the country", "সারা দেশ")}</small>
        <h2>{t("Explore by division", "বিভাগ অনুযায়ী দেখুন")}</h2>
        <div className="chips">
          {areas
            .filter((x) => x.type === "division")
            .map((x) => (
              <Link key={x.id} href={"/explore/" + x.id}>
                {t(x.name, x.bn)}
              </Link>
            ))}
        </div>
        <Link className="more" href="/map">{t("Open interactive map","মানচিত্র খুলুন")} <ArrowUpRight size={18}/></Link>
        <div className="atlas"><GeoMap ids={places.map(p=>p.id)} active={selected} onSelect={select}/>
        <div className="atlas-detail" key={selected}>{photos[selected]&&<img loading="lazy" src={photos[selected]} alt={active.name}/>}<small>{active.kind} · {get(active.parent!).name}</small><h3>{t(active.name,active.bn)}</h3><p>{active.spots?.join(" · ")}</p>
        <Link className="more" href={"/destinations/"+selected}>{t("Destination guide","বিস্তারিত")} <ArrowUpRight size={18}/></Link></div></div>
        <div className="places-strip">{places.map(p=><button key={p.id} aria-pressed={p.id===selected} onClick={()=>select(p.id)}>{t(p.name,p.bn)}</button>)}</div>
      </motion.section>
    </>
  );
}
export function Explore({ division = "", favorites = false }) {
  const likes = useUI((s) => s.favorites),
    t = useText(),
    [query, set] = useState(""),
    [kind, filter] = useState(0);
  const results = (favorites ? likes.map(get) : query ? all : places).filter(
    (x) =>
      (!division || x.parent?.startsWith(division)) &&
      matches(x,kind) &&
      [x.name, x.bn, get(x.parent!).name, get(x.parent!).bn]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <div className="wrap page">
      <small>
        8 {t("divisions", "বিভাগ")} · 64 {t("districts", "জেলা")}
      </small>
      <h2>
        {favorites
          ? t("Favorites", "পছন্দের জায়গা")
          : division
            ? get(division).name
            : t("Explore Bangladesh", "ঘুরে দেখুন বাংলাদেশ")}
      </h2>
      <Link className="more" href="/map">{t("Explore on map","মানচিত্রে দেখুন")} <MapPin size={18}/></Link>
      <label className="search">
        <Search />
        <input
          placeholder={t(
            "Search destinations, districts or upazilas",
            "গন্তব্য, জেলা বা উপজেলা খুঁজুন",
          )}
          value={query}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <Categories value={kind} onChange={filter}/>
      <Cards items={results.slice(0, 60)} />
      {!results.length && (
        <p>{t("No destinations yet.", "এখনও কোনো গন্তব্য নেই।")}</p>
      )}
    </div>
  );
}
