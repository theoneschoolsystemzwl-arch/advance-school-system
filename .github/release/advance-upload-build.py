from pathlib import Path
import sys,subprocess
root=Path(sys.argv[1]);source=Path(__file__).resolve().parent
def one(s,a,b):
 assert s.count(a)==1,(a[:120],s.count(a))
 return s.replace(a,b,1)
def fn(s,name,body):
 start=s.index('async function '+name+'(') if 'async function '+name+'(' in s else s.index('function '+name+'(')
 # All targeted legacy functions terminate immediately before a new top-level line.
 end=s.index('\n',start)
 if s[start:end].endswith('{'):
  end=s.index('\n}',end)+2
 return one(s,s[start:end],body)
p=root/'app.js';s=p.read_text()
s=fn(s,'advanceLogoFile',"""async function advanceLogoFile(file){const b=await advanceUploadImage(file,{maxBytes:advanceUploadLimits.logo,maxSide:320,png:true});return b?advanceUploadDataURL(b):''}""")
s=fn(s,'advancePublicCompress',"""async function advancePublicCompress(file,previous){
 if(!file?.size){if(!previous?.startsWith('data:')||previous.length<=60000)return advancePublicImage(previous);file=await (await fetch(previous)).blob();}
 const b=await advanceUploadImage(file,{maxBytes:advanceUploadLimits.public,maxSide:1000});return advanceUploadDataURL(b)
}""")
s=fn(s,'validateImage',"""function validateImage(file){return advanceUploadCheck(file)}""")
s=fn(s,'compressImage',"""async function compressImage(file){const b=await advanceUploadImage(file,{maxBytes:advanceUploadLimits.profile,maxSide:800});return b?advanceUploadDataURL(b):''}""")
s=one(s,'const IMAGE_MAX_BYTES=3*1024*1024, imageCache=new WeakMap();',(source/'advance-upload-normalizer.js').read_text()+'\nconst imageCache=new WeakMap();')
s=s.replace('accept="image/jpeg,image/png,image/webp"','accept="image/*"')
s=s.replace('accept="image/jpeg,image/png,image/webp,image/gif,image/avif"','accept="image/*"')
p.write_text(s)
p=root/'employee.js';s=p.read_text()
s=fn(s,'teacherAgreementFile',"""async function teacherAgreementFile(file){const d=await advanceUploadDocument(file,advanceUploadLimits.agreement);if(!d)return null;const {name,mime,base64}=d;return {name,mime,base64}}""")
s=fn(s,'pdf',"""async function pdf(file){const d=await advanceUploadDocument(file,advanceUploadLimits.cv,{pdfOnly:true});return d?.base64||''}""")
s=one(s,"label+' · PDF/JPG/PNG, up to 120 KB'","label+' · Photo / PDF (auto compress)'")
s=one(s,"i.accept='application/pdf,image/jpeg,image/png';inputs[key]=i;const note=E('p','No file');notes[key]=note;section.append(note)","i.accept='application/pdf,image/*';inputs[key]=i;const note=E('p','No file');note.setAttribute('role','status');i.addEventListener('change',()=>{if(i.files[0])note.textContent='Selected · will resize automatically on save'});notes[key]=note;section.append(note)")
s=one(s,"const file=await teacherAgreementFile(input.files[0]);if(file){documents[key]=file;changed=true}","if(input.files[0])notes[key].textContent='Optimizing document…';const file=await teacherAgreementFile(input.files[0]);if(file){documents[key]=file;changed=true;notes[key].textContent='Ready · '+Math.ceil(file.base64.length*3/4/1024)+' KB'}")
s=s.replace("CV (PDF, max 350 KB)","CV (photo or PDF · auto compress)").replace("cv.accept='application/pdf'","cv.accept='application/pdf,image/*'")
p.write_text(s)
p=root/'academic.js';s=p.read_text()
s=fn(s,'ppSmartCompress',"""async function ppSmartCompress(file){const b=await advanceUploadImage(file,{maxBytes:advanceUploadLimits.question,maxSide:1600,minSide:320});const data=await advanceUploadDataURL(b);if(!ppSmartValidImage(data))throw Error('Diagram could not be fitted to the storage limit.');return data}""")
p.write_text(s)
for name in ('app.js','employee.js','academic.js'):subprocess.run(['node','--check',str(root/name)],check=True)
subprocess.run(['node',str(source/'test-upload-normalizer.cjs'),str(root)],check=True)

# Apply verified Owner-equivalent operational authority after the complete UI build.
subprocess.run([sys.executable,str(source/'advance-owner-pay-family-parity.py'),'ui',str(root)],check=True)
for name in ('app.js','employee.js','academic.js','role-accounts.js','bootstrap.js'):subprocess.run(['node','--check',str(root/name)],check=True)
subprocess.run(['node',str(source/'test-owner-pay-family-parity.cjs'),str(root)],check=True)
