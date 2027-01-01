export type Item={name:string,q:number,u:string,product?:string}
export type Meal={id:string,kind:number,count:number}
export type Recipe={id:string,title:string,minutes:number,macros:number[],kcal:number,tags:string[],types:number[],items:Item[],steps:string[]}
export type Reading={stamp:string,amount:number|null,crossed:number|null,percent:number|null,rule:string,url:string}
export type Offer={id:string,name:string,sku:string,chain:string,address:string,history:Reading[]}
export type Database={recipes:Recipe[],offers:Offer[]}
export type Expense={day:string,name:string,cost:number}
export type Plan={people:number,kcal:number,budget:number,likes:string[],exclude:string[],days:Record<string,Meal[]>,pantry:Item[],extras:Item[],done:Record<string,number>,hidden:Record<string,number>,costs:Record<string,number>,expenses:Expense[]}
export const kinds=['Завтрак','Обед','Ужин','Перекус']
export const days=['Пн','Вт','Ср','Чт','Пт','Сб','Вс']
export const slots=(n:number)=>n===2?[0,2]:n===4?[0,1,3,2]:[0,1,2]
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Omsk'}).format(new Date())
export const day=(d:string)=>new Date(d+'T12:00:00Z')
export const shift=(d:string,n:number)=>new Date(day(d).valueOf()+86400000*n).toISOString().slice(0,10)
export const monday=(d:string)=>shift(d,-((day(d).getUTCDay()+6)%7))
export const span=(d:string,n=7)=>Array.from({length:n},(_,i)=>shift(d,i))
export const format=(d:string,opts:Intl.DateTimeFormatOptions={day:'numeric',month:'long'})=>day(d).toLocaleDateString('ru-RU',{...opts,timeZone:'UTC'})
export const short=(d:string)=>format(d,{day:'numeric',month:'short'}).replace('.','')
export const word=(n:number,a:string,b:string,c:string)=>n%100>=11&&n%100<=14?c:n%10===1?a:n%10>=2&&n%10<=4?b:c
export const persons=(n:number)=>n+' '+word(n,'человек','человека','человек')
export const portions=(n:number)=>n+' '+word(n,'порция','порции','порций')
export const cash=(v:number)=> (v/100).toLocaleString('ru-RU',{minimumFractionDigits:v%100?2:0,maximumFractionDigits:2})+' ₽'
export const lower=(v:string)=>v.trim().toLowerCase().replaceAll('ё','е')
export function key(i:Item){return i.product?'@'+i.product:lower(i.name)+'|'+i.u}
export const quantity=(i:Item)=>i.q.toLocaleString('ru-RU',{maximumFractionDigits:3})+' '+i.u
export function starter(d:string):Plan{
 const days:Plan['days']={}
 const recipes=[['oats','chicken','pesto'],['toast','chic','paste'],['berry','salad2','filet'],['avo','bowl','tomato'],['eggs','rice','chic'],['yog','soup','pasta'],['toast','chicken','bowl']]
 span(monday(d)).forEach((date,i)=>{days[date]=recipes[(i+7-(day(d).getUTCDay()+6)%7)%7].map((id,kind)=>({id,kind,count:0}))})
 return {days,people:2,likes:[],exclude:[],budget:0,kcal:2000,extras:[],pantry:[],done:{},hidden:{},costs:{},expenses:[]}
}
export const qty=(n:number)=>Math.round(n*1000)/1000
export function merge(items:Item[]){
 const m=new Map<string,Item>()
 for(const item of items){const k=key(item);m.set(k,{...item,q:qty((m.get(k)?.q||0)+item.q)})}
 return Array.from(m.values())
}
export const allowed=(r:Recipe,exclude:string[])=>!exclude.some(e=>r.tags.includes(e)||r.items.some(i=>lower(i.name).includes(lower(e))))
export function pick(recipes:Recipe[],exclude:string[],kinds:number[],target:number,prev:Meal[]=[]):Meal[]|null{
 const options=kinds.map(k=>recipes.filter(r=>r.types.includes(k)&&allowed(r,exclude)))
 if(options.some(o=>!o.length))return null
 let best=Infinity, final:Meal[]|null=null
 for(let i=0;i<80;i++){
  const group:Recipe[]=[]
  for(const opts of options){
   const available=opts.filter(x=>!group.includes(x))
   if(available.length)group.push(available[Math.floor(Math.random()*available.length)])
  }
  if(group.length!==kinds.length)continue
  const score=Math.abs(target-group.reduce((a,b)=>a+b.kcal,0))+Math.random()*180+group.filter(r=>prev.some(m=>r.id===m.id)).length*230
  if(score<best){best=score;final=group.map((r,j)=>({id:r.id,kind:kinds[j],count:0}))}
 }
 return final
}
export function groceries(p:Plan,dates:string[],recipes:Recipe[]){
 const needs=dates.flatMap(d=>(p.days[d]||[]).flatMap(m=>recipes.find(r=>r.id===m.id)?.items.map(i=>({...i,q:i.q*(m.count||p.people)}))||[]))
 const pantry=merge(p.pantry)
 return merge([...needs,...p.extras]).map(i=>({...i,q:qty(i.q-(pantry.find(x=>key(x)===key(i))?.q||0))})).filter(i=>i.q>0)
}
// Only explicitly reviewed recipe-to-package substitutions. Never join brands across chains.
const bindings:Record<string,[string,number]>={
 'молоко 2,5%|мл':['1899800733',930],
 'сахар|г':['3133780401',1000],
 'гречка|г':['PASSIM Гречневая Алтайская крупа 500г',500],
 'йогурт греческий 2%|г':['Йогурт Греческий Томское молоко 2% 260г ПЭТ',260],
 'масло сливочное 72,5%|г':['Масло Алтайская Буренка 72,5%, 180 г',180],
 'сливки 11%|мл':['Сливки питьевые Parmalat Comfort б/лакт. у/паст 11% 200г',0],
 'сыр маасдам 45%|г':['Сыр 45% "Сыробогатов" Маасдам, 180 г',180],
}
export function quote(item:Item,offers:Offer[],card:boolean){
 const b=bindings[key(item)]
 if(!item.product&&!b?.[1])return
 const offer=offers.find(o=>item.product?o.id===item.product:(o.sku||o.name)===b[0])
 if(!offer)return
 const h=offer.history[0],n=Math.ceil(item.q/(item.product?1:b[1]))
 if(!h.amount||(!card&&/карт/i.test(h.rule))||(/от 3 шт/i.test(h.rule)&&n<3))return
 return {offer,n,cost:n*h.amount}
}
export function comparisons(items:Item[],offers:Offer[],card:boolean){
 const stores=[...new Set(offers.map(o=>o.address))]
 const results=stores.map(address=>{
  const catalog=offers.filter(o=>o.address===address)
  const lines=items.map(i=>quote(i,catalog,card))
  return {chain:catalog[0].chain,address,lines,count:lines.filter(Boolean).length,sum:lines.reduce((s,l)=>s+(l?.cost||0),0)}
 })
 return results.sort((a,b)=>b.count-a.count||a.sum-b.sum)
}
