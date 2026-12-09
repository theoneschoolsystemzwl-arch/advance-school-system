// Open the real admission form; authorized staff confirm all mandatory school fields.
window.AdvanceVisitorAdmissionTransfer=async function(source,finish){
 const x=current();need(6,x);if(!x)throw Error('Select an open academic session first.');
 const old=Object.values(registry.parents).find(p=>p.visitorApplicationId===source.id);
 if(old){const students=Object.values(registry.students).filter(p=>p.account===old.number).map(p=>p.ad);await finish(old.number,students);return}
 if(!Array.isArray(source.payload.children)||!source.payload.children.length)throw Error('No student application found.');
 admissionEdit=null;admissionCounter=1;group=1;tab=6;academicContentOpen=true;render();
 const form=document.querySelector('form[data-ad-form="save"]:not([data-edit-account])');if(!form)throw Error('Admission form unavailable.');
 const set=(key,value)=>{const field=form.elements.namedItem(key);if(field&&value!=null&&value!=='')field.value=String(value)};
 const d=source.payload;set('guardian',d.name);set('city',d.city);set('visitorName',d.name);set('visitorPhone',d.phone);set('father_name',d.fatherName);set('father_cnic',d.fatherCnic);set('father_phone',d.phone);set('father_residence',d.address);set('mother_name',d.motherName);
 const asFile=(key,file)=>{if(!file)return;const field=form.elements.namedItem(key);if(!field)return;const dt=new DataTransfer();dt.items.add(file);field.files=dt.files;field.dispatchEvent(new Event('change',{bubbles:true}))};
 for(const [n,c] of d.children.entries()){
  const i=n+1;if(n){const row=form.querySelector('#ad-children');row.insertAdjacentHTML('beforeend',childBlock(x,i));admissionCounter=i}
  set('name_'+i,c.name);set('dob_'+i,c.dob);set('bform_'+i,c.bform);set('gender_'+i,c.gender);
  if(validISO(c.admissionDate)&&c.admissionDate<=today()&&c.admissionDate<=x.end)set('date_'+i,c.admissionDate);
  const normalized=v=>String(v||'').toLowerCase().replace(/^(class|grade)\s*/,'').replace(/[^a-z0-9]/g,'');
  const cls=x.classes.find(v=>v.active&&normalized(v.name)===normalized(c.class));if(cls){set('class_'+i,cls.id);form.elements.namedItem('class_'+i).dispatchEvent(new Event('change',{bubbles:true}))}
  asFile('photo_'+i,source.files['student-photo-'+c.slotId]);
 }
 updateRollPreview(form);form.advanceVisitorTransfer={id:source.id,finish};
 const label=document.createElement('p');label.className='panel';label.textContent='Visitor '+source.id.toUpperCase()+' · Review the parent, student, class, section and fee fields, then save to issue official account and student IDs. Certificates remain in the original visitor application.';form.prepend(label);
};
