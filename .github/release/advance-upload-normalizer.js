/* TOSS on-device upload normalization. Input size may exceed the storage limit;
 * only the finished bytes are checked against each destination's existing budget. */
const advanceUploadLimits=Object.freeze({profile:200*1024,logo:200*1024,public:44970,question:104970,agreement:120*1024,cv:350000});
const advanceUploadInputLimit=80*1024*1024;
function advanceUploadCheck(file){if(!file||!file.size)return false;if(file.size>advanceUploadInputLimit)throw Error('This file exceeds the 80 MB device processing limit. Select a smaller source file.');return true}
async function advanceUploadIsPdf(file){const h=new Uint8Array(await file.slice(0,5).arrayBuffer());return h.length===5&&h[0]===37&&h[1]===80&&h[2]===68&&h[3]===70&&h[4]===45}
async function advanceUploadBase64(blob){const bytes=new Uint8Array(await blob.arrayBuffer());let out='';for(let n=0;n<bytes.length;n+=8192)out+=String.fromCharCode(...bytes.subarray(n,n+8192));return btoa(out)}
async function advanceUploadDataURL(blob){return 'data:'+blob.type+';base64,'+await advanceUploadBase64(blob)}
function advanceUploadName(file,mime){const stem=String(file.name||'document').replace(/\.[^.]*$/,'').slice(0,230);return (stem||'document')+({ 'application/pdf':'.pdf','image/png':'.png','image/jpeg':'.jpg'}[mime]||'')}
async function advanceUploadDecode(file){
 let bitmap;try{if(typeof createImageBitmap==='function'){bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});if(bitmap.width&&bitmap.height)return {image:bitmap,width:bitmap.width,height:bitmap.height,close:()=>bitmap.close()};bitmap.close()}}catch(_){}
 const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();if(!img.naturalWidth||!img.naturalHeight)throw Error('Empty image');return {image:img,width:img.naturalWidth,height:img.naturalHeight,close:()=>URL.revokeObjectURL(url)}}catch(_){URL.revokeObjectURL(url);throw Error('This picture cannot be opened. Select a readable image or convert unsupported camera formats to JPG.')}
}
function advanceUploadCanvasBlob(canvas,type,quality){return new Promise((resolve,reject)=>canvas.toBlob(b=>b&&b.size?resolve(b):reject(Error('Image encoding failed.')),type,quality))}
async function advanceUploadFit(source,w,h,{maxBytes,maxSide=1600,minSide=1,png=false}){
 const c=document.createElement('canvas'),ctx=c.getContext('2d');if(!ctx)throw Error('Image processing is unavailable.');
 let side=Math.min(maxSide,Math.max(w,h));
 try{for(let step=0;step<28;step++){
  const scale=Math.min(1,side/Math.max(w,h));c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
  if(png){ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(source,0,0,c.width,c.height);const b=await advanceUploadCanvasBlob(c,'image/png');if(b.size<=maxBytes)return b}
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(source,0,0,c.width,c.height);
  for(const q of [.88,.78,.66,.54,.42,.30,.20,.12]){const b=await advanceUploadCanvasBlob(c,'image/jpeg',q);if(b.size<=maxBytes)return b}
  if(side<=minSide)break;side=Math.max(minSide,Math.floor(side*.78));
 }
 throw Error('This document cannot fit the storage limit at a readable size. Split it into smaller documents.');
 }finally{c.width=c.height=0}
}
async function advanceUploadImage(file,options){
 if(!advanceUploadCheck(file))return null;
 const img=await advanceUploadDecode(file);
 try{return await advanceUploadFit(img.image,img.width,img.height,options)}finally{img.close()}
}
// Compact PDF writer for JPEG pages. Exact byte offsets; all input pages are included in order.
async function advanceUploadPdfFromJpegs(pages){
 if(!pages.length)throw Error('No pages to save.');
 const enc=new TextEncoder(),parts=[],offsets=[0];let length=0;
 const append=v=>{const b=typeof v==='string'?enc.encode(v):v;parts.push(b);length+=b.byteLength};
 const obj=(id,body)=>{offsets[id]=length;append(id+' 0 obj\n');append(body);append('\nendobj\n')};
 append('%PDF-1.4\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 for(let i=0;i<pages.length;i++){
  const p=pages[i],id=3+i*3,w=Math.max(1,Math.round(p.pageWidth||p.width)),h=Math.max(1,Math.round(p.pageHeight||p.height)),b=new Uint8Array(await p.blob.arrayBuffer());
  obj(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Im '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>');
  offsets[id+1]=length;append((id+1)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+p.width+' /Height '+p.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+b.byteLength+' >>\nstream\n');append(b);append('\nendstream\nendobj\n');
  const content='q '+w+' 0 0 '+h+' 0 0 cm /Im Do Q\n';obj(id+2,'<< /Length '+enc.encode(content).byteLength+' >>\nstream\n'+content+'endstream');
 }
 const xref=length;append('xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'})
}
async function advanceUploadJpegPage(blob,pageWidth,pageHeight){
 const im=await advanceUploadDecode(blob);try{return {blob,width:im.width,height:im.height,pageWidth,pageHeight}}finally{im.close()}
}
async function advanceUploadPdf(file,maxBytes){
 if(!advanceUploadCheck(file))return null;
 if(!await advanceUploadIsPdf(file)){
  const image=await advanceUploadImage(file,{maxBytes:maxBytes-1500,maxSide:1800,minSide:320});
  const page=await advanceUploadJpegPage(image);return advanceUploadPdfFromJpegs([page]);
 }
 const lib=await import('/ocr/pdf.min.mjs'),base=location.origin+'/ocr/';
 lib.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
 const task=lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,standardFontDataUrl:base+'standard_fonts/',cMapUrl:base+'cmaps/',cMapPacked:true});
 try{
  const pdf=await task.promise;if(!pdf.numPages)throw Error('PDF has no pages.');
  if(file.size<=maxBytes)return new Blob([file],{type:'application/pdf'});
  // Rasterize only oversized PDFs. Maintain the page count, aspect ratio and page order.
  const perPage=Math.floor((maxBytes-900*pdf.numPages-600)/pdf.numPages);
  if(perPage<2600)throw Error('This PDF has too many pages for one upload. Split it into smaller documents.');
  const pages=[];
  for(let i=1;i<=pdf.numPages;i++){
   const p=await pdf.getPage(i),original=p.getViewport({scale:1}),scale=Math.min(3,2000/Math.max(original.width,original.height)),view=p.getViewport({scale}),c=document.createElement('canvas');
   c.width=Math.ceil(view.width);c.height=Math.ceil(view.height);
   try{await p.render({canvasContext:c.getContext('2d'),viewport:view,background:'white'}).promise;const b=await advanceUploadFit(c,c.width,c.height,{maxBytes:perPage,maxSide:1800,minSide:320});pages.push(await advanceUploadJpegPage(b,original.width,original.height))}
   finally{c.width=c.height=0;p.cleanup()}
  }
  const blob=await advanceUploadPdfFromJpegs(pages);if(blob.size>maxBytes)throw Error('PDF still exceeds the storage limit. Split it into smaller documents.');return blob;
 }finally{await task.destroy()}
}
async function advanceUploadDocument(file,maxBytes,{pdfOnly=false}={}){
 if(!advanceUploadCheck(file))return null;
 const blob=pdfOnly||await advanceUploadIsPdf(file)?await advanceUploadPdf(file,maxBytes):await advanceUploadImage(file,{maxBytes,maxSide:1800,minSide:320});
 if(!blob||blob.size>maxBytes)throw Error('File could not be fitted to the storage limit.');
 return {name:advanceUploadName(file,blob.type),mime:blob.type,base64:await advanceUploadBase64(blob),size:blob.size};
}
