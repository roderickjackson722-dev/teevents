import { brandedResendFetch } from "@/lib/brandEmail";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database, Json } from "@/integrations/supabase/types";
import { documentSchema, sensitiveQuestion, answerQuestion, shownPrograms } from "./content";
import { canChooseProgram, fullServiceTotals, money } from "./pricing";
import { choiceNotification, acceptanceSchema, type Acceptance } from "./choiceNotification";
import { resolveSelectionBox } from "./selectionBoxes";

const COLS="id,access_token,payload,updated_at,recipient_email,status,sent_at,sent_to,send_count,program_chosen,program_chosen_at";
const tokenSchema=z.string().regex(/^[a-f0-9]{64}$/);
// Narrow capability RPCs return only the linked document, never activity or tokens.
function publicClient() {
 const key=process.env['SUPABASE_PUBLISHABLE_KEY']!;
 return createClient<Database>(process.env['SUPABASE_URL']!,key,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>{const h=new Headers(init?.headers);if(key.startsWith('sb_')&&h.get('Authorization')===`Bearer ${key}`)h.delete('Authorization');h.set('apikey',key);return fetch(input,{...init,headers:h});}}});
}
export const listWebDocuments=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).handler(async({context})=>{
 const role=await context.supabase.rpc("has_role",{_user_id:context.userId,_role:"admin"});
 if(role.error||role.data!==true)throw new Error("Platform admin access is required.");
 const {data,error}=await context.supabase.from("proposal_web_documents").select(COLS).order("updated_at",{ascending:false});
 if(error)throw new Error("Could not load client proposals.");
 return (data||[]).map(r=>({...r,payload:documentSchema.parse(r.payload)}));
});
export const saveWebDocument=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.object({id:z.string().uuid().optional(),payload:documentSchema,recipientEmail:z.string().trim().max(320).email().or(z.literal("")).optional(),status:z.enum(["draft","sent","accepted","declined","accepted_pending_confirmation"]).optional()}).parse(v)).handler(async({context,data})=>{
 const role=await context.supabase.rpc("has_role",{_user_id:context.userId,_role:"admin"});
 if(role.error||role.data!==true)throw new Error("Platform admin access is required.");
 if(!shownPrograms(data.payload).length)throw new Error("Select at least one program.");
 if(data.payload.closureEnabled&&shownPrograms(data.payload).includes("Full Service Management")&&!data.payload.fullService)throw new Error("Full Service pricing is required.");
 const value={payload:data.payload as unknown as NonNullable<Json>,updated_at:new Date().toISOString(),...(data.recipientEmail!==undefined?{recipient_email:data.recipientEmail||null}:{}),...(data.status?{status:data.status}:{})};
 const q=data.id?context.supabase.from("proposal_web_documents").update(value).eq("id",data.id):context.supabase.from("proposal_web_documents").insert({...value,created_by:context.userId});
 const {data:row,error}=await q.select(COLS).single();
 if(error||!row)throw new Error("Could not save client proposal.");
 return {...row,payload:documentSchema.parse(row.payload)};
});
export const deleteWebDocument=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.object({id:z.string().uuid()}).parse(v)).handler(async({context,data})=>{
 const role=await context.supabase.rpc("has_role",{_user_id:context.userId,_role:"admin"});
 if(role.error||role.data!==true)throw new Error("Platform admin access is required.");
 const {error}=await context.supabase.from("proposal_web_documents").delete().eq("id",data.id);
 if(error)throw new Error("Could not remove client link.");return {ok:true};
});
export const getWebActivity=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.object({id:z.string().uuid()}).parse(v)).handler(async({context,data})=>{
 const role=await context.supabase.rpc("has_role",{_user_id:context.userId,_role:"admin"});
 if(role.error||role.data!==true)throw new Error("Platform admin access is required.");
 const rows=[];
 for(let offset=0;;offset+=1000){const {data:batch,error}=await context.supabase.from("proposal_web_activity").select("recorded_at,visit_id,kind,value").eq("proposal_id",data.id).order("recorded_at").range(offset,offset+999);if(error)throw new Error("Could not load viewing activity.");rows.push(...(batch||[]));if((batch?.length||0)<1000)return rows;}
});
export const readWebDocument=createServerFn({method:"GET"}).inputValidator((v:unknown)=>z.object({token:tokenSchema}).parse(v)).handler(async({data})=>{
 const {data:payload,error}=await publicClient().rpc("read_proposal_web",{_token:data.token});
 if(error)throw new Error("Could not load this proposal.");if(!payload)return null;return documentSchema.parse(payload);
});
/** Admin-only open details: visitor IP and approximate location from the hosting edge (no outside lookup). */
function openDetails():string{
 try{const req=getRequest() as Request&{cf?:Record<string,unknown>};const h=(n:string)=>req.headers.get(n)||"";const cf=req.cf||{};
  const pick=(v:unknown)=>typeof v==="string"?v.slice(0,80):"";
  const ip=(h("cf-connecting-ip")||h("x-real-ip")||h("x-forwarded-for").split(",")[0]||"").trim().slice(0,64);
  const d={ip,city:pick(cf.city)||decodeURIComponent(h("cf-ipcity")).slice(0,80),region:pick(cf.region)||h("cf-region").slice(0,80),country:pick(cf.country)||h("cf-ipcountry").slice(0,8),agent:h("user-agent").slice(0,300)};
  return JSON.stringify(d).slice(0,2000);}catch{return "";}
}
const eventSchema=z.object({token:tokenSchema,visit:z.string().uuid(),kind:z.enum(["open","section","time","call","print"]),value:z.string().max(2000).default("")});
export const trackWebDocument=createServerFn({method:"POST"}).inputValidator((v:unknown)=>eventSchema.parse(v)).handler(async({data})=>{
 const value=data.kind==="open"?openDetails():data.value;
 const {data:ok,error}=await publicClient().rpc("record_proposal_web",{_token:data.token,_visit:data.visit,_kind:data.kind,_value:value});
 if(error||!ok)throw new Error("Viewing activity could not be saved.");return {ok:true};
});
export const askWebQuestion=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({token:tokenSchema,visit:z.string().uuid(),question:z.string().trim().min(1).max(2000)}).parse(v)).handler(async({data})=>{
 if(sensitiveQuestion(data.question))throw new Error("Please do not include sensitive information in your question.");
 const client=publicClient();const {data:payload,error}=await client.rpc("read_proposal_web",{_token:data.token});
 if(error||!payload)throw new Error("This proposal link is unavailable.");
 const {data:ok,error:saveError}=await client.rpc("record_proposal_web",{_token:data.token,_visit:data.visit,_kind:"question",_value:data.question});
 if(saveError||!ok)throw new Error("Your question could not be saved. Please try again.");
 return {answer:answerQuestion(data.question,documentSchema.parse(payload))};
});
export const chooseWebProgram=createServerFn({method:"POST"}).inputValidator((v:unknown)=>z.object({token:tokenSchema,program:z.enum(["No Cost to Start","Per Event","Per League","Enterprise","Full Service Management"]),selectionBoxId:z.string().min(1).max(100).optional(),origin:z.string().url().optional(),acceptance:acceptanceSchema.optional()}).parse(v)).handler(async({data}):Promise<{ok:true;checkoutUrl?:string}>=>{
 const result=await recordChoice(data);
 if(data.selectionBoxId)return result;
 if(data.program!=="Enterprise"&&data.program!=="Full Service Management")return result;
 return {ok:true,checkoutUrl:await depositCheckout(data.token,data.program,data.origin)};
});
const DEPOSIT_PROGRAMS=new Set(["Enterprise","Full Service Management"]);
/** Card checkout for the deposit; amount is always computed server-side from the saved proposal. */
async function depositCheckout(token:string,program:string,rawOrigin?:string){
 if(!DEPOSIT_PROGRAMS.has(program))throw new Error("No deposit for this program.");
 const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
 const {data:row}=await supabaseAdmin.from("proposal_web_documents").select("id,payload,program_chosen").eq("access_token",token).single();
 if(!row||row.program_chosen!==program)throw new Error("Your choice could not be confirmed. Please contact info@teevents.golf.");
 const d=documentSchema.parse(row.payload);
 const cents=program==="Enterprise"?299900:Math.round((d.fullService?fullServiceTotals(d.fullService).deposit:0)*100);
 if(!Number.isFinite(cents)||cents<50)throw new Error("The deposit amount isn't set on this proposal. Please contact info@teevents.golf.");
 const allowed=["https://www.teevents.golf","https://teevents.golf","https://teevents.lovable.app"];
 const origin=rawOrigin&&(allowed.includes(rawOrigin)||/^https:\/\/[a-z0-9-]+(--[a-z0-9-]+)?\.lovable\.app$/.test(rawOrigin)||rawOrigin.startsWith("http://localhost"))?rawOrigin:"https://www.teevents.golf";
 const key=process.env["STRIPE_SECRET_KEY"];if(!key)throw new Error("Card payments are not available right now. Your choice was recorded; Rod will follow up.");
 const label=program==="Enterprise"?"TeeVents Enterprise, annual ($2,999)":`TeeVents Full Service Management, 50% deposit${d.fields.event?` for ${d.fields.event}`:""}`;
 const body=new URLSearchParams({mode:"payment","line_items[0][quantity]":"1","line_items[0][price_data][currency]":"usd","line_items[0][price_data][unit_amount]":String(cents),"line_items[0][price_data][product_data][name]":label.slice(0,250),success_url:`${origin}/proposal/${token}?deposit=paid`,cancel_url:`${origin}/proposal/${token}?deposit=cancelled#closure`,"metadata[proposal_web_document_id]":row.id,"metadata[program]":program,"metadata[source]":"proposal_deposit","payment_intent_data[metadata][proposal_web_document_id]":row.id,"payment_intent_data[metadata][program]":program});
 const res=await fetch("https://api.stripe.com/v1/checkout/sessions",{method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/x-www-form-urlencoded","Idempotency-Key":`proposal-deposit-${row.id}-${cents}-${Math.floor(Date.now()/3600000)}`},body,signal:AbortSignal.timeout(15000)});
 const json=await res.json() as {url?:string;error?:{message?:string}};
 if(!res.ok||!json.url){console.error("Proposal deposit checkout failed",res.status,json.error?.message);throw new Error("Your choice was recorded, but card checkout could not open. Please try again or contact info@teevents.golf.");}
 return json.url;
}
type Program="No Cost to Start"|"Per Event"|"Per League"|"Enterprise"|"Full Service Management";
async function recordChoice(data:{token:string;program:Program;selectionBoxId?:string;acceptance?:Acceptance}):Promise<{ok:true}>{
 const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
 const {data:row,error}=await supabaseAdmin.from("proposal_web_documents").select("id,payload,status,updated_at,program_chosen,acceptance_email_sent_at").eq("access_token",data.token).single();
 if(error||!row)throw new Error("This proposal is unavailable.");
 const d=documentSchema.parse(row.payload);
 const custom=d.selectionBoxes!==undefined;
 if(custom&&!data.selectionBoxId)throw new Error("Choose one of the offered options.");
 if(data.selectionBoxId&&!custom)throw new Error("This proposal no longer uses custom options. Refresh and choose again.");
 const box=data.selectionBoxId?resolveSelectionBox(d,data.selectionBoxId,data.program):null;
 if(box&&!data.acceptance)throw new Error("Your signature and qualifying answers are required.");
 const {data:priorSignatures,error:signatureReadError}=await supabaseAdmin.from("proposal_web_activity").select("value").eq("proposal_id",row.id).eq("kind","signature");
 if(signatureReadError)throw new Error("Your saved signature could not be checked. Please try again.");
 if(box&&priorSignatures?.length){const prior=JSON.parse(priorSignatures[0].value) as {selectionBoxId?:string};if(prior.selectionBoxId!==box.id)throw new Error("A different option was already signed. Contact Rod to change your choice.");}
 if(!d.closureEnabled)throw new Error("This proposal is not available for a start choice.");
 if(row.program_chosen&&row.program_chosen!==data.program)throw new Error("Your choice has already been recorded. Rod will follow up.");
 if(!row.program_chosen&&!canChooseProgram(row.status,shownPrograms(d),data.program,d.fields.validUntil))throw new Error("This proposal must be marked Sent and still valid before you can choose a program. Please contact Rod.");
 const key=process.env["RESEND_API_KEY"];
 if(!key)throw new Error("Your choice could not be sent to Rod. Please contact info@teevents.golf.");
 const {data:choice,error:ce}=await supabaseAdmin.rpc("choose_proposal_program",{_token:data.token,_program:data.program,_expected_updated_at:row.updated_at});
 if(ce||!choice)throw new Error("The proposal changed or is not available. Refresh and try again.");
 const saved=z.object({id:z.string().uuid(),payload:documentSchema,chosen_at:z.string(),email_sent_at:z.string().nullable()}).parse(choice);
 if(saved.email_sent_at)return {ok:true};
 if(data.acceptance){const {count}=await supabaseAdmin.from("proposal_web_activity").select("id",{count:"exact",head:true}).eq("proposal_id",saved.id).eq("kind","signature");
  if(!count){const encoded=JSON.stringify({program:data.program,...data.acceptance,...(box?{selectionBoxId:box.id}:{})});const values=encoded.length<=2000?[encoded]:Array.from({length:Math.ceil(encoded.length/700)},(_,part)=>JSON.stringify({selectionBoxId:box?.id,part,data:encoded.slice(part*700,(part+1)*700)}));const visit_id=crypto.randomUUID();const {error:se}=await supabaseAdmin.from("proposal_web_activity").insert(values.map(value=>({proposal_id:saved.id,visit_id,kind:"signature",value})));if(se)throw new Error("Your signature could not be saved. Please try again.");}}
 const response=await brandedResendFetch({method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json","Idempotency-Key":`proposal-choice-${saved.id}`},body:JSON.stringify({from:"TeeVents Golf Management <info@notifications.teevents.golf>",...choiceNotification(saved.payload,data.program,saved.chosen_at,data.acceptance,data.selectionBoxId)}),signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new Error("Your choice was recorded, but Rod's email was not accepted. Please try the same button again.");
 const {error:ue}=await supabaseAdmin.from("proposal_web_documents").update({acceptance_email_sent_at:new Date().toISOString()}).eq("id",saved.id);
 if(ue)throw new Error("Your choice was recorded and Rod was emailed. Please refresh before retrying.");
 return {ok:true};
}
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
/** Admin-confirmed single-recipient send. Status becomes Sent only after Resend accepts the email. */
export const sendWebDocument=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator((v:unknown)=>z.object({id:z.string().uuid(),recipientEmail:z.string().trim().max(320).email(),note:z.string().max(2000).optional(),subject:z.string().max(200).optional(),body:z.string().max(5000).optional(),origin:z.string().url()}).parse(v)).handler(async({context,data})=>{
 const role=await context.supabase.rpc("has_role",{_user_id:context.userId,_role:"admin"});
 if(role.error||role.data!==true)throw new Error("Platform admin access is required.");
 const allowed=["https://www.teevents.golf","https://teevents.golf","https://teevents.lovable.app"];
 const origin=allowed.includes(data.origin)||/^https:\/\/[a-z0-9-]+(--[a-z0-9-]+)?\.lovable\.app$/.test(data.origin)||data.origin.startsWith("http://localhost")?data.origin:"https://www.teevents.golf";
 const {data:row,error}=await context.supabase.from("proposal_web_documents").select("id,access_token,payload,send_count").eq("id",data.id).single();
 if(error||!row)throw new Error("Save the client copy before sending.");
 const d=documentSchema.parse(row.payload);
 const key=process.env["RESEND_API_KEY"];if(!key)throw new Error("Email is not configured. Nothing was sent.");
 const link=`${origin}/proposal/${row.access_token}`;const name=d.fields.preparedFor||"there";const ev=d.fields.event?` for ${d.fields.event}`:"";
 const note=(data.note||"").trim();
 const {signatureHtml,signatureText,fillEmail}=await import("./emailSignature");const {defaultEmailSubject,defaultEmailBody}=await import("./content");
 const bodyText=fillEmail((data.body||"").trim()||defaultEmailBody,name,ev);const subject=fillEmail((data.subject||"").trim()||defaultEmailSubject,name,ev).replace(/[\r\n]/g," ");
 const html=`<div style="font-family:Georgia,serif;color:#1a1a1a;max-width:560px">${bodyText.split(/\n{2,}/).map(p=>`<p>${esc(p).replace(/\n/g,"<br>")}</p>`).join("")}${note?`<p>${esc(note).replace(/\n/g,"<br>")}</p>`:""}<p><a href="${link}" style="display:inline-block;background:#F5A623;color:#1a5c38;padding:12px 20px;border-radius:6px;font-weight:bold;text-decoration:none">View Your Proposal</a></p>${signatureHtml()}</div>`;
 const text=`${bodyText}\n\n${note?note+"\n\n":""}View your proposal: ${link}\n\n${signatureText}`;
 const res=await brandedResendFetch({method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify({from:"TeeVents Golf Management <info@notifications.teevents.golf>",reply_to:"info@teevents.golf",to:[data.recipientEmail],subject,html,text}),signal:AbortSignal.timeout(15000)});
 if(!res.ok){const body=await res.text();console.error(`Proposal send failed [${res.status}]: ${body}`);throw new Error(`The email was not accepted (${res.status}). Nothing was marked Sent.`);}
 const now=new Date().toISOString();
 const {data:upd,error:ue}=await context.supabase.from("proposal_web_documents").update({status:"sent",sent_at:now,sent_to:data.recipientEmail,recipient_email:data.recipientEmail,send_count:(row.send_count||0)+1}).eq("id",row.id).select(COLS).single();
 if(ue||!upd)throw new Error("The email was sent, but the Sent status could not be saved. Refresh before sending again.");
 return {...upd,payload:documentSchema.parse(upd.payload)};
});
