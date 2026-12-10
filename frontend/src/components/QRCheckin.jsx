import {ScheduleDetails} from "./BookingDetails";
import {useState,useRef,useEffect} from "react";
import {Camera,ScanLine,ImagePlus,X} from "lucide-react";
import jsQR from "jsqr";
import api,{errMsg} from "../api";

export default function QRCheckin({onChange}){
 const [code,setCode]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[result,setResult]=useState(null),[camera,setCamera]=useState(false);
 const video=useRef(null),stream=useRef(null),frame=useRef(0),generation=useRef(0),locked=useRef(false),file=useRef(null),mounted=useRef(true);
 const stop=()=>{generation.current++;cancelAnimationFrame(frame.current);stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(video.current)video.current.srcObject=null;if(mounted.current)setCamera(false)};
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop()}},[]);
 const verify=async(raw)=>{
   if(locked.current)return;
   const value=String(raw||"").trim();
   if(!/^(SMARTSLOT:)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)){setError("This is not a valid SmartSlot booking pass.");return}
   locked.current=true;stop();setBusy(true);setError("");setResult(null);
   try{const {data}=await api.post("/provider/check-in",{code:value});if(mounted.current){setResult(data);setCode("");}await onChange?.();}
   catch(e){if(mounted.current)setError(e.response?.data?.toast_only?"":errMsg(e))}
   finally{locked.current=false;if(mounted.current)setBusy(false)}
 };
 const startCamera=async()=>{
   stop();setError("");setResult(null);
   if(!navigator.mediaDevices?.getUserMedia){setError("Camera access requires HTTPS or localhost. You can upload a QR image or enter the code instead.");return}
   const token=generation.current;setCamera(true);
   try{
     const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
     if(!mounted.current||generation.current!==token){media.getTracks().forEach(t=>t.stop());return}
     stream.current=media;const v=video.current;if(!v){stop();return}v.srcObject=media;await v.play();
     if(generation.current!==token)return;
     const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});let last=0;
     const scan=(time)=>{
       if(generation.current!==token)return;
       if(v.readyState>=2&&v.videoWidth&&time-last>150){
         last=time;const scale=Math.min(1,900/v.videoWidth);canvas.width=Math.round(v.videoWidth*scale);canvas.height=Math.round(v.videoHeight*scale);ctx.drawImage(v,0,0,canvas.width,canvas.height);
         const img=ctx.getImageData(0,0,canvas.width,canvas.height),qr=jsQR(img.data,img.width,img.height,{inversionAttempts:"attemptBoth"});
         if(qr&&/^SMARTSLOT:/i.test(qr.data)){stop();verify(qr.data);return}
       }
       frame.current=requestAnimationFrame(scan);
     };
     frame.current=requestAnimationFrame(scan);
   }catch(e){if(generation.current===token){stop();setError(e.name==="NotAllowedError"?"Camera permission was denied. Allow camera access or use another check-in method.":"Unable to open camera. Try uploading the QR pass or entering the code.");}}
 };
 const upload=async(e)=>{
   const selected=e.target.files?.[0];e.target.value="";if(!selected)return;
   stop();setError("");setResult(null);setBusy(true);
   try{
     if(selected.size>15*1024*1024)throw Error("Choose an image smaller than 15 MB.");
     const bitmap=await createImageBitmap(selected);
     const canvas=document.createElement("canvas"),scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height));
     canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
     const ctx=canvas.getContext("2d");ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
     const img=ctx.getImageData(0,0,canvas.width,canvas.height),qr=jsQR(img.data,img.width,img.height,{inversionAttempts:"attemptBoth"});
     if(!qr)throw Error("No QR code found. Choose a clear image of the booking pass.");
     if(mounted.current)await verify(qr.data);
   }catch(e){if(mounted.current)setError(e.message||"Unable to read image.")}
   finally{if(mounted.current)setBusy(false)}
 };
 return <section className="card space-y-3">
   <h2 className="font-semibold flex items-center gap-2"><ScanLine size={20}/> Customer check-in</h2>
   <p className="text-sm text-slate-500">Scan the customer's SmartSlot QR pass to check them in during their booked time.</p>
   <div className="flex flex-wrap gap-2">
     <button type="button" className="btn" disabled={busy} onClick={camera?stop:startCamera}>{camera?<X size={16}/>:<Camera size={16}/>} {camera?"Close camera":"Scan QR pass"}</button>
     <button type="button" className="btn-ghost" disabled={busy} onClick={()=>file.current?.click()}><ImagePlus size={16}/> Upload QR image</button>
     <input type="file" accept="image/*" ref={file} hidden onChange={upload}/>
   </div>
   {camera&&<div className="relative mx-auto max-w-md overflow-hidden rounded-xl bg-black"><video ref={video} muted playsInline className="w-full min-h-48 object-contain"/><div className="pointer-events-none absolute inset-0 flex items-center justify-center"><div className="h-40 w-40 rounded-xl border-2 border-white opacity-80"/></div><p className="absolute bottom-0 w-full bg-black/60 p-2 text-center text-sm text-white">Place the QR code inside the square</p></div>}
   <form className="space-y-2" onSubmit={e=>{e.preventDefault();verify(code)}}>
     <label className="block text-sm">Or enter the booking code manually<input className="input mt-1" required value={code} onChange={e=>setCode(e.target.value)} placeholder="SMARTSLOT:…"/></label>
     <button className="btn-ghost" disabled={busy}>{busy?"Verifying…":"Verify check-in"}</button>
   </form>
   {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
   {result&&<div role="status" className="rounded-lg bg-green-50 p-3 text-green-800"><b>Customer checked in successfully</b><p className="text-sm">{result.customer.name} · {result.service.name}</p><p className="text-xs">Booking #{result.id}</p><ScheduleDetails start={result.start} end={result.end}/></div>}
 </section>;
}
